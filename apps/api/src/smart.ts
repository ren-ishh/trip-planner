import { Hono } from 'hono'
import { z } from 'zod'

const coords = z.object({lat:z.string().min(1).pipe(z.coerce.number<string>().min(-90).max(90)),lng:z.string().min(1).pipe(z.coerce.number<string>().min(-180).max(180))})
const daily = z.object({
  time:z.array(z.string().regex(/^\d{4}-\d{2}-\d{2}$/)).max(7),
  weather_code:z.array(z.number().int().nullable()).max(7),
  temperature_2m_max:z.array(z.number().nullable()).max(7),
  temperature_2m_min:z.array(z.number().nullable()).max(7),
  precipitation_probability_max:z.array(z.number().min(0).max(100).nullable()).max(7)
}).refine(d=>Object.values(d).every(v=>v.length===d.time.length))
const quote = z.object({title:z.string().trim().min(1).max(500)})
export const smart = new Hono()
smart.get('/weather',async c=>{
  const q=coords.safeParse(c.req.query())
  if(!q.success)return c.json({error:{code:'INVALID_QUERY',message:'Invalid location'}},400)
  const url=new URL('https://api.open-meteo.com/v1/forecast')
  url.search=new URLSearchParams({latitude:String(q.data.lat),longitude:String(q.data.lng),daily:'weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max',timezone:'auto',forecast_days:'7'}).toString()
  try{
    const r=await fetch(url.toString(),{signal:AbortSignal.timeout(7000),redirect:'error'})
    if(!r.ok)throw Error()
    const d=daily.parse((await r.json() as {daily:unknown}).daily)
    c.header('Cache-Control','public, max-age=900')
    return c.json({checkedAt:new Date().toISOString(),days:d.time.map((date,i)=>({date,code:d.weather_code[i],high:d.temperature_2m_max[i],low:d.temperature_2m_min[i],rain:d.precipitation_probability_max[i]}))})
  }catch{return c.json({error:{code:'WEATHER_UNAVAILABLE',message:'Forecast unavailable'}},503)}
})
smart.get('/video-title',async c=>{
  const id=c.req.query('id')
  if(!id||!/^[A-Za-z0-9_-]{11}$/.test(id))return c.json({error:{code:'INVALID_QUERY',message:'Invalid video identifier'}},400)
  const url=new URL('https://www.youtube.com/oembed')
  url.search=new URLSearchParams({url:'https://www.youtube.com/watch?v='+id,format:'json'}).toString()
  try{
    const r=await fetch(url.toString(),{signal:AbortSignal.timeout(7000),redirect:'error'})
    if(!r.ok)throw Error()
    return c.json(quote.parse(await r.json()))
  }catch{return c.json({error:{code:'VIDEO_UNAVAILABLE',message:'Public video title unavailable'}},503)}
})
