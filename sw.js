'use strict'
// One content-addressed bundle per release and registration scope.
const assets = {
  "index.html": "a1cec4de7f315c53d8710becc412a68ec7e3b56eafccaa17f085680daca4ad67",
  "app.webmanifest": "8a26ef0125888569b7d390fd587d3bfbd1e35e0935f8ddc26cd12133e18d88f6",
  "orbi-180.png": "faabfece8e23f43148a599553f761f06ae2052bb5becae94c19294af3baf7a8e",
  "orbi-192.png": "cff1a704d6d6d67d7e20bd79dfd9e48a91064d51a6d259c6b3e0930ab6f71d14",
  "orbi-512.png": "7788a9bc071ea4f87b6315ca90df6c3dfbe86d29450732e453efb64401192ca1"
}
const root = self.registration.scope
const prefix = 'orbi-normal:' + encodeURIComponent(root) + ':'
const name = prefix + 'e2524f687e56e126'
const urls = new Map(Object.keys(assets).map(file => [new URL(file,root).href,file]))
const canonical = new URL('index.html',root).href

// Prepare a complete offline copy before retiring the old one. A rolling
// deployment or a sign-in page must never replace a working offline build.
self.addEventListener('install',event=>{
  event.waitUntil((async()=>{
    const cache=await caches.open(name)
    await Promise.all([...urls].map(async([url,file])=>{
      const response=await fetch(url,{cache:'reload',credentials:'same-origin'})
      if(!response.ok || response.redirected)throw Error('Unavailable '+file)
      const hash=await crypto.subtle.digest('SHA-256',await response.clone().arrayBuffer())
      if(Array.from(new Uint8Array(hash),v=>v.toString(16).padStart(2,'0')).join('')!==assets[file])
        throw Error('Pending update for '+file)
      await cache.put(url,response)
    }))
    await self.skipWaiting()
  })())
})
self.addEventListener('activate',event=>{
  event.waitUntil((async()=>{
    await Promise.all((await caches.keys()).filter(k=>k.startsWith(prefix)&&k!==name).map(k=>caches.delete(k)))
    await self.clients.claim()
  })())
})
// Network first even for an installed app. Only the exact game and its small
// set of static icons/manifest fall back, never other pages under this origin.
self.addEventListener('fetch', event=>{
  const request=event.request
  if(request.method!=='GET')return
  const url=new URL(request.url)
  url.search='';url.hash=''
  const key=url.href===root ? canonical : url.href
  if(!urls.has(key))return
  event.respondWith((async()=>{
    const network=fetch(request,{cache:'no-store'}).catch(()=>undefined)
    let timer
    const timeout=new Promise(resolve=>{timer=setTimeout(resolve,2000)})
    const live=await Promise.race([network,timeout])
    clearTimeout(timer)
    if(live?.ok || live?.type==='opaqueredirect')return live
    const local=await caches.match(key,{cacheName:name}).catch(()=>undefined)
    return local || live || await network || Response.error()
  })())
})
