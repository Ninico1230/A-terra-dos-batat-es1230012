const { WebSocketServer } = require('ws');
const http = require('http');
const server = http.createServer((req,res)=>{res.writeHead(200,{'content-type':'text/plain; charset=utf-8'});res.end('Cidade Batata multiplayer online');});
const wss = new WebSocketServer({server});
const rooms = new Map();
const alphabet='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
function makeCode(){let c;do{c='';for(let i=0;i<6;i++)c+=alphabet[Math.floor(Math.random()*alphabet.length)];}while(rooms.has(c));return c;}
function send(ws,data){if(ws.readyState===1)ws.send(JSON.stringify(data));}
function players(room){return [...room.players.values()].map(p=>({id:p.id,name:p.name,x:p.x,z:p.z,yaw:p.yaw}));}
function broadcast(room,data,except=null){for(const p of room.players.values())if(p.ws!==except)send(p.ws,data);}
function remove(ws){const p=ws.player;if(!p)return;const room=rooms.get(p.code);ws.player=null;if(!room)return;room.players.delete(p.id);broadcast(room,{type:'player-left',playerId:p.id,name:p.name,players:players(room)});if(room.players.size===0)rooms.delete(p.code);}
wss.on('connection',ws=>{ws.on('message',raw=>{let m;try{m=JSON.parse(raw.toString())}catch{return}if(!m||typeof m.type!=='string')return;
 if(m.type==='create'){const code=makeCode(),id=require('crypto').randomUUID(),name=String(m.name||'Batata').slice(0,18);const room={players:new Map()};const p={id,name,x:MEET_X,z:MEET_Z,yaw:0,code,ws};room.players.set(id,p);rooms.set(code,room);ws.player=p;send(ws,{type:'created',code,playerId:id,players:players(room)});return;}
 if(m.type==='join'){const code=String(m.code||'').toUpperCase(),room=rooms.get(code);if(!room){send(ws,{type:'error',message:'SALA NÃO ENCONTRADA'});return;}const id=require('crypto').randomUUID(),p={id,name:String(m.name||'Batata').slice(0,18),x:MEET_X,z:MEET_Z,yaw:0,code,ws};room.players.set(id,p);ws.player=p;send(ws,{type:'joined',code,playerId:id,players:players(room)});broadcast(room,{type:'player-joined',player:p,players:players(room)},ws);return;}
 if(m.type==='move'&&ws.player){const p=ws.player;p.x=Number.isFinite(m.x)?Math.max(-10000,Math.min(10000,m.x)):p.x;p.z=Number.isFinite(m.z)?Math.max(-10000,Math.min(10000,m.z)):p.z;p.yaw=Number.isFinite(m.yaw)?m.yaw:p.yaw;const room=rooms.get(p.code);if(room)broadcast(room,{type:'state',players:players(room)},ws);}
 });ws.on('close',()=>remove(ws));ws.on('error',()=>remove(ws));});
const PORT=process.env.PORT||8080;server.listen(PORT,'0.0.0.0',()=>console.log('Cidade Batata multiplayer listening on '+PORT));
// A spawn point válido do mapa compartilhado; todos aparecem na área central.
const MEET_X=48,MEET_Z=48;
