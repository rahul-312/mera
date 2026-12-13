const api=process.env.API_URL||'http://127.0.0.1:8000'
export default {devIndicators:false,async rewrites(){return ['api','media'].map(path=>({source:'/'+path+'/:path*',destination:api+'/'+path+'/:path*'+(path==='api'?'/':'')}))}}
