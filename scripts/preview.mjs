import {build} from 'esbuild'
import {readFile,writeFile} from 'node:fs/promises'
const inline=async path=>'data:'+(path.endsWith('svg')?'image/svg+xml':path.endsWith('webp')?'image/webp':'font/woff2')+';base64,'+(await readFile('public/'+path)).toString('base64')
const app=await build({
 stdin:{resolveDir:process.cwd(),loader:'jsx',contents:`
  import {createRoot} from 'react-dom/client'
  import Studio from './pages/index.js'
  import Privacy from './pages/privacy.js'
  import Guide from './pages/guide.js'
  import Terms from './pages/terms.js'
  import Contact from './pages/contact.js'
  const root=createRoot(document.querySelector('#app'))
  function render(){
    const Page=({privacy:Privacy,terms:Terms,guide:Guide,contact:Contact})[location.hash.slice(1)]||Studio
    root.render(<Page auth={false} ai={false} store={null}/>)
    window.scrollTo(0,0)
  }
  addEventListener('hashchange',render)
  render()
 `},
 bundle:true,minify:true,write:false,outfile:'preview.js',platform:'browser',jsx:'automatic',
 define:{'process.env.NODE_ENV':'"production"','process.env.NEXT_PUBLIC_ADS_ENABLED':'"false"','process.env.NEXT_PUBLIC_ADSENSE_CLIENT':'""','process.env.NEXT_PUBLIC_ADSENSE_SLOT':'""'},
 plugins:[{name:'preview',setup(b){
   b.onResolve({filter:/^(next\/head|next\/script|next-auth\/react)$/},args=>({path:args.path,namespace:'offline'}))
   b.onLoad({filter:/.*/,namespace:'offline'},()=>({contents:'export default function Hidden(){return null} export const useSession=()=>({data:null}), signIn=()=>{}, signOut=()=>{}'}))
   b.onLoad({filter:/[\\/](pages|components)[\\/].*\.js$/},async args=>{
      let source=await readFile(args.path,'utf8')
      source=source.replace(/export async function getServerSideProps[\s\S]*?const empty/, 'const empty').replace(/href="\//g,'href="#')
      if(args.path.endsWith('guide.js'))source=source.replace(/export async function getServerSideProps[\s\S]*?export default function Guide/,'export default function Guide')
      for(const path of ['mark.svg','mascot.webp'])source=source.replaceAll('/'+path,await inline(path))
      return {contents:source,loader:'jsx'}
   })
 }}]
})
let css=await readFile('styles/globals.css','utf8')
for(const [url,path] of css.matchAll(/\/(fonts\/display\/[\w-]+\.woff2)/g))css=css.replace(url,await inline(path))
css+='\n/* '+(await readFile('public/fonts/display/LICENSES.txt','utf8')).replaceAll('*/','* /')+' */'
for(const path of ['products.webp',...['ExtraBold','Bold','Regular','SemiBold'].map(x=>'fonts/pretendard/Pretendard-'+x+'.woff2')])css=css.replaceAll('/'+path,await inline(path))
css+=app.outputFiles.find(f=>f.path.endsWith('.css'))?.text||''
const marble='data:image/jpeg;base64,'+(await readFile('public/sunlit-marble.jpg')).toString('base64')
const js=app.outputFiles.find(f=>f.path.endsWith('.js')).text.replaceAll('/sunlit-marble.jpg',marble).replaceAll('/products.webp',await inline('products.webp')).replaceAll('</script','<\\/script')
if(js.includes('OPENAI_IMAGE_KEY')||js.includes('OPENAI_API_KEY')||js.includes('POLAR_ACCESS_TOKEN'))throw Error('Server code in client preview')
await writeFile('../GetCaption-V2-Preview.html','<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>GetCaption · Offline Studio</title><style>'+css+'</style><body><div id="app"></div><script>'+js+'</script></body></html>')
