(() => {
 class PrivateRoomConnection {
  constructor(onEvent,onStatus){this.onEvent=onEvent;this.onStatus=onStatus;this.attempt=0;this.seen=new Set();this.generation=0;this.seq=-1;this.retry=0;this.offset=0;this.pending=null;this.samples=[];}
  async open(id){this.close();this.id=id;this.owner=account?.user.id;this.epoch=accountEpoch;this.stopped=false;this.seq=-1;this.seen.clear();await this.connect(this.generation);}
  valid(g){return !this.stopped&&this.generation===g&&this.owner===account?.user.id&&this.epoch===accountEpoch;}
  serverNow(timestamp=performance.now()){return timestamp+this.offset;}
  async connect(g){
   if(!this.valid(g)||document.hidden)return;const attempt=++this.attempt;this.onStatus('connecting');
   try{
    const start=performance.now(),snapshot=await request('private-games?action=room&id='+encodeURIComponent(this.id)),end=performance.now();
    if(!this.valid(g)||this.attempt!==attempt)return;this.offset=snapshot.serverTime-(start+end)/2;this.deliver(snapshot);
    const url=new URL('/api/private-games',location.origin);url.protocol=location.protocol==='https:'?'wss:':'ws:';url.searchParams.set('action','socket');url.searchParams.set('id',this.id);
    const ws=new WebSocket(url);this.ws=ws;
    ws.onopen=()=>{if(!this.valid(g)||this.ws!==ws){ws.close();return;}this.retry=0;if(this.pending)this.pending.retried=false;this.onStatus('connected');this.lastPong=performance.now();this.ping=setInterval(()=>{if(ws.readyState!==1)return;if(performance.now()-this.lastPong>45000){ws.close();return;}ws.send('ping');},15000);};
    ws.onmessage=e=>{if(!this.valid(g)||this.ws!==ws)return;if(e.data==='pong'){this.lastPong=performance.now();return;}let m;try{m=JSON.parse(e.data);}catch{return;}if(m.version!==1||m.roomId!==this.id)return;
     if(m.eventId===this.pending?.command.eventId){const p=this.pending;this.pending=null;clearTimeout(this.commandTimer);this.samples.push(performance.now()-p.sent);this.samples=this.samples.slice(-80);m.type==='command.rejected'?p.reject(Error(m.payload.error)):p.resolve(m);}
     if(m.type==='command.rejected'){this.onStatus('rejected',m.payload.error);ws.send(JSON.stringify({version:1,roomId:this.id,type:'snapshot.requested',eventId:crypto.randomUUID(),seq:this.seq,payload:{}}));return;}
     this.deliver(m);
     if(this.pending&&!this.pending.retried){this.pending.retried=true;ws.send(JSON.stringify(this.pending.command));}
    };
    ws.onclose=e=>{if(!this.valid(g)||this.ws!==ws)return;clearInterval(this.ping);this.onStatus('disconnected');if(e.code===4003){this.stopped=true;this.onStatus('forbidden','O acesso a esta sala mudou. Volte ao Privado.');this.rejectPending('O acesso à sala mudou.');return;}this.reconnect(g);};
    ws.onerror=()=>{if(this.valid(g)&&this.ws===ws)this.onStatus('disconnected');};
   }catch(error){if(!this.valid(g)||this.attempt!==attempt)return;this.onStatus('disconnected',error.message);if([401,403,404].includes(error.status)){this.stopped=true;this.onStatus('forbidden',error.message);this.rejectPending(error.message);}else this.reconnect(g);}
  }
  deliver(m){const key=m.seq+':'+m.eventId;if(!m.payload?.snapshot||!Number.isSafeInteger(m.seq)||m.seq<this.seq||this.seen.has(key))return;this.seen.add(key);if(this.seen.size>200)this.seen.delete(this.seen.values().next().value);this.seq=m.seq;this.snapshot=m.payload.snapshot;this.onEvent(m);}
  reconnect(g){clearTimeout(this.retryTimer);if(document.hidden)return;if(this.retry>=6){this.onStatus('retry','Não foi possível reconectar. Tente novamente.');return;}const delay=Math.min(20000,750*2**this.retry++);this.retryTimer=setTimeout(()=>this.connect(g),delay);}
  send(type,payload={}){
   if(this.pending)return Promise.reject(Error('Aguarde a confirmação da jogada anterior.'));
   if(this.ws?.readyState!==1)return Promise.reject(Error('Aguarde a conexão com a sala.'));
   const command={version:1,roomId:this.id,eventId:crypto.randomUUID(),seq:this.seq,type,payload};
   return new Promise((resolve,reject)=>{this.pending={command,resolve,reject,sent:performance.now(),retried:true};this.ws.send(JSON.stringify(command));clearTimeout(this.commandTimer);this.commandTimer=setTimeout(()=>{if(this.pending){this.pending.retried=false;this.ws?.close();}},12000);});
  }
  rejectPending(message){clearTimeout(this.commandTimer);if(this.pending){this.pending.reject(Error(message));this.pending=null;}}
  suspend(){clearTimeout(this.retryTimer);clearInterval(this.ping);this.ws?.close();}
  resume(){if(!this.id||this.stopped||[0,1].includes(this.ws?.readyState))return;this.retry=0;this.connect(this.generation);}
  close(){this.stopped=true;this.generation++;clearTimeout(this.retryTimer);clearTimeout(this.commandTimer);clearInterval(this.ping);this.ws?.close();this.ws=null;this.rejectPending('A sala foi fechada.');}
  metrics(){const samples=[...this.samples].sort((a,b)=>a-b);return {commands:samples.length,p50:samples[Math.floor(samples.length*.5)]||0,p95:samples[Math.floor(samples.length*.95)]||0};}
 }
 window.PrivateRoomConnection=PrivateRoomConnection;
})();
