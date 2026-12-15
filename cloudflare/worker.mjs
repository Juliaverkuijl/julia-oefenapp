const maxCiphertext = 500000;
const maxDevices = 8;
const hex = /^[a-f0-9]{64}$/;
const deviceId = /^[a-f0-9]{32}$/;
const base64 = /^[A-Za-z0-9+/]+={0,2}$/;
const json = (body,status=200) => Response.json(body,{status,headers:{'Cache-Control':'no-store'}});

export default {
  async fetch(request, env) {
    const origin = request.headers.get('Origin');
    const allowed = origin === env.APP_ORIGIN;
    const cors = allowed ? {'Access-Control-Allow-Origin':origin,'Vary':'Origin'} : {};
    if (new URL(request.url).pathname !== '/sync' || !allowed) return json({error:'not-found'},404);
    if (request.method === 'OPTIONS') return new Response(null,{status:204,headers:{
      ...cors,'Access-Control-Allow-Methods':'GET, PUT, OPTIONS',
      'Access-Control-Allow-Headers':'Authorization, Content-Type, X-Device',
      'Access-Control-Max-Age':'86400'
    }});
    const room = request.headers.get('Authorization')?.match(/^Bearer (.+)$/)?.[1];
    if (!room || !hex.test(room)) return new Response(null,{status:401,headers:cors});
    const response = await env.FAMILIES.get(env.FAMILIES.idFromName(room)).fetch(request);
    const headers = new Headers(response.headers);
    for (const [name,value] of Object.entries(cors)) headers.set(name,value);
    return new Response(response.body,{status:response.status,headers});
  }
};

export class FamilyPortfolio {
  constructor(ctx) {
    this.sql=ctx.storage.sql;
    this.sql.exec('CREATE TABLE IF NOT EXISTS devices (id TEXT PRIMARY KEY, packet TEXT NOT NULL)');
  }

  async fetch(request) {
    if(request.method==='PUT'){
      const id=request.headers.get('X-Device')||'';
      if(!deviceId.test(id))return json({error:'invalid-device'},400);
      // Stop reading at the limit even when Content-Length is missing.
      const reader=request.body?.getReader();
      if(!reader)return json({error:'invalid-packet'},400);
      const decoder=new TextDecoder();
      let bytes=0,body='';
      while(true){
        const {value,done}=await reader.read();
        if(done)break;
        bytes+=value.length;
        if(bytes>maxCiphertext+100){await reader.cancel();return json({error:'too-large'},413)}
        body+=decoder.decode(value,{stream:true});
      }
      body+=decoder.decode();
      let packet;
      try{packet=JSON.parse(body)}catch{return json({error:'invalid-packet'},400)}
      if(!packet||typeof packet.iv!=='string'||packet.iv.length!==16||!base64.test(packet.iv)||
         typeof packet.data!=='string'||packet.data.length>maxCiphertext||!base64.test(packet.data))
        return json({error:'invalid-packet'},400);
      const exists=this.sql.exec('SELECT 1 FROM devices WHERE id = ?',id).toArray().length;
      if(!exists&&this.sql.exec('SELECT count(*) AS n FROM devices').one().n>=maxDevices)
        return json({error:'device-limit'},409);
      this.sql.exec('INSERT INTO devices (id, packet) VALUES (?, ?) ON CONFLICT(id) DO UPDATE SET packet=excluded.packet',id,JSON.stringify({iv:packet.iv,data:packet.data}));
    }else if(request.method!=='GET'){
      return json({error:'method'},405);
    }
    const devices=this.sql.exec('SELECT id, packet FROM devices').toArray()
      .map(row=>({id:row.id,...JSON.parse(row.packet)}));
    return json({devices});
  }
}
