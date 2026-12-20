import Link from 'next/link'

export function Brand({className='of-brand'}:{className?:string}) {
  return <Link href="/" className={className} aria-label="Chicagoland Dental home">
    <svg aria-hidden="true" width="35" height="40" viewBox="0 0 36 42" fill="none">
      <path fill="currentColor" d="M18 0C8 0 .75 7.6.75 17.2c0 9.1 10.19 19.27 15.61 23.45 1 .76 2.27.76 3.28 0 5.42-4.18 15.61-14.35 15.61-23.45C35.25 7.6 28 0 18 0Z"/>
      <path fill="white" d="M8.5 13.8C8.5 9.9 11 8 13.9 8c1.6 0 3 1 4.1 1s2.5-1 4.1-1c2.9 0 5.4 1.9 5.4 5.8 0 2.6-1.6 4.7-2.4 7.7-.9 3.4-1.5 6.4-3.3 6.4-2.3 0-1.4-8.4-3.8-8.4s-1.5 8.4-3.8 8.4c-1.8 0-2.4-3-3.3-6.4-.8-3-2.4-5.1-2.4-7.7Z"/>
      <path stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" d="M11.7 14.3c.1-1.8 1-2.8 2.5-3"/>
    </svg>
    <span>Chicagoland <b>Dental</b></span>
  </Link>
}
