import {gzipSync,gunzipSync} from 'node:zlib'
import {demand} from './contract'
import {digest,type Book} from './ledger'
import type {Health} from './public'

// The manifest is the only commit point. A rejected upload can leave immutable,
// unreferenced blocks, never a half-readable set of terms or history.
export interface Objects {
  newest():Promise<number>
  get(path:string):Promise<Uint8Array|null>
  create(path:string,body:Uint8Array):Promise<boolean>
  status(body:Uint8Array):Promise<void>
}
export interface Journal {
  last():Promise<Book|null>
  read(sequence:number):Promise<Book>
  append(book:Book):Promise<boolean>
  health():Promise<Health|null>
  record(health:Health):Promise<void>
}
type Index=Omit<Book,'entries'|'events'> & {list:string[]; activity:string[]}
const bytes=(obj:unknown)=>Buffer.from(JSON.stringify(obj),'utf8')
const manifest=(seq:number)=>'journal/'+String(seq).padStart(12,'0')+'.json'
export const statusPath='health/status.json'
const block=(sha:string)=>'blocks/'+sha+'.gz'
export class ImmutableJournal implements Journal {
  private known=new Set<string>()
  private cache:Book|null=null
  constructor(private store:Objects) {}
  private async chunks(rows:unknown[],size:number) {
    const keys:string[]=[]
    for(let i=0;i<rows.length;i+=size) {
      const data=gzipSync(bytes(rows.slice(i,i+size)))
      demand(data.byteLength<=4_000_000,'oversize')
      const key=digest(data)
      if(!this.known.has(key)) {
        if(!await this.store.create(block(key),data)) {
          const racing=await this.store.get(block(key))
          demand(racing && digest(racing)===key,'storage')
        }
        this.known.add(key)
      }
      keys.push(key)
    }
    return keys
  }
  private async expand<T>(keys:string[]):Promise<T[]> {
    const result:T[]=[]
    for(let i=0;i<keys.length;i+=6) {
      const batch=await Promise.all(keys.slice(i,i+6).map(async key=>{
        demand(/^[a-f0-9]{64}$/.test(key),'storage')
        const content=await this.store.get(block(key))
        demand(content && digest(content)===key,'storage')
        const records=JSON.parse(gunzipSync(content,{maxOutputLength:16_000_000}).toString('utf8'))
        demand(Array.isArray(records),'storage')
        this.known.add(key)
        return records as T[]
      }))
      for(const page of batch) result.push(...page)
    }
    return result
  }
  async read(sequence:number):Promise<Book> {
    demand(Number.isSafeInteger(sequence) && sequence>0,'storage')
    if(this.cache?.sequence===sequence) return this.cache
    const raw=await this.store.get(manifest(sequence))
    demand(raw,'storage')
    const {list,activity,...meta}=JSON.parse(Buffer.from(raw).toString('utf8')) as Index
    demand(meta.format===1 && meta.sequence===sequence && Array.isArray(list) && Array.isArray(activity),'storage')
    const [entries,events]=await Promise.all([
      this.expand<Book['entries'][number]>(list),this.expand<Book['events'][number]>(activity),
    ])
    return this.cache={...meta,entries,events:events.reverse()}
  }
  async last() {
    const seq=await this.store.newest()
    return seq?this.read(seq):null
  }
  async append(book:Book) {
    const {entries,events,...meta}=book
    const [list,activity]=await Promise.all([this.chunks(entries,256),this.chunks([...events].reverse(),256)])
    const header:Index={...meta,list,activity}
    const created=await this.store.create(manifest(book.sequence),bytes(header))
    if(created) this.cache=book
    return created
  }
  async health():Promise<Health|null> {
    const content=await this.store.get(statusPath)
    if(!content) return null
    const h=JSON.parse(Buffer.from(content).toString('utf8')) as Health
    demand(typeof h.attemptedAt==='string' && Number.isFinite(Date.parse(h.attemptedAt)) && Number.isInteger(h.failures),'storage')
    return h
  }
  async record(h:Health) {
    const data=bytes(h)
    if(h.problem && h.failures>0) await this.store.create('issues/'+Date.parse(h.attemptedAt)+'-'+h.problem+'.json',data)
    await this.store.status(data)
  }
}

// Process-local adapter used by tests and local development, never by Vercel.
export class MemoryObjects implements Objects {
  files=new Map<string,Uint8Array>()
  async newest() {
    return Math.max(0,...[...this.files.keys()].filter(k=>k.startsWith('journal/')).map(k=>Number(k.slice(8,20))))
  }
  async get(path:string) {return this.files.get(path) ?? null}
  async create(path:string,body:Uint8Array) {
    if(this.files.has(path)) return false
    this.files.set(path,body)
    return true
  }
  async status(body:Uint8Array) {this.files.set(statusPath,body)}
}
