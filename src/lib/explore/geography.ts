import type {Point} from './model'
import zipData from './people.json'

/** Modeled shares from 2020–24 tract counts, allocated to 2020 block points.
 * Direct ZIP population and income still come from the ZIP tables. */
export type Context={
  under18?:number; over65?:number; bachelors?:number; owners?:number
  highIncome?:number; newHomes?:number; households?:number
}
export const people:Record<string,Context>=zipData
export type Grid={
  version:1; width:number; height:number; left:Point; step:number
  miles:number; zips:string[]; population:number[]
}
