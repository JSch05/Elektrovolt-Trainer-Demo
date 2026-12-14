function model(f,s,t,k,temp=18.9,operation="Auto",level="Leer",lampTest=false,gateClosed=false,repaired=false,heatCall=temp<19){
 // Nodes A–F; a coil links E to N as a reference only when E is not live.
 const fault=repaired?0:f;
 const stopConducts=fault===10?t:fault===8||(!t&&fault!==2);
 const startConducts=s&&fault!==3;
 const returnIntact=fault!==9;
 const full=level==='Voll',wet=level!=='Leer',hand=operation==='Hand',auto=operation==='Auto';
 const edges=f===7?
  pumpEdges({stop:!t,dry:wet,hand,auto,start:s,aux:k,tank:full&&repaired}): // Fault: B1 does not close electrically.
  f===11?[[0,1,true],[1,2,!t],[2,3,heatCall],[3,4,true]]:
  [[0,1,fault!==1],[1,2,stopConducts],[2,3,startConducts],[3,4,fault!==5],[2,4,k&&fault!==4]];
 function reach(root,links){
  const found=new Set([root]);
  for(let size=-1;size!==found.size;){
   size=found.size;
   for(const [a,b,on] of links)if(on){if(found.has(a))found.add(b);if(found.has(b))found.add(a)}
  }
  return found;
 }
 const live=reach(0,edges),neutral=reach(5,[...edges,[4,5,returnIntact&&!live.has(4)]]);
 const v=Array.from({length:f===7?11:6},(_,i)=>live.has(i)?230:neutral.has(i)?0:null);
 if(f===6||f===9)v.push(returnIntact?0:v[4]); // A2 directly at the coil.
 if(f===11)v.push(v[2],v[3]);
 return {k:live.has(4)&&fault!==6&&returnIntact,v};
}
function settle(f,s,t,k,...inputs){
 const first=model(f,s,t,k,...inputs);
 return first.k===k?first:model(f,s,t,first.k,...inputs);
}
function gateSignalModel(open,closed,stop,test,repaired){
 const k2=open, k3=closed&&repaired, k1=!stop&&(k3||test);
 // A–K: D and E are the same junction; F and I share N.
 // G floats only when B2 is open and the line to K3 remains broken.
 return {k:k1,k2,k3,lamp:k1,v:[
  230,230,stop?(k3||test?0:null):230,k1?230:0,k1?230:0,0,
  closed?230:repaired?0:null,k3?230:0,0,230,k2?230:0
 ]};
}
function gateDriveModel(open,closed,stop,command,wasUp,wasDown,healthy=false){
 function conduct(up,down){
  const paths=gateDriveEdges({stop:!stop,limitUp:!open,limitDown:!closed,lockUp:!down,lockDown:!up,
   driveUp:command==='up',driveDown:command==='down',holdUp:up,holdDown:down&&healthy});
  const follow=(start,wires)=>{
   const reached=new Set([start]);
   for(let size=-1;size!==reached.size;){
    size=reached.size;
    for(const [a,b,on] of wires)if(on){if(reached.has(a))reached.add(b);if(reached.has(b))reached.add(a);}
   }
   return reached;
  };
  const live=follow(0,paths);
  const zero=follow(5,[...paths,[3,5,!live.has(3)],[4,5,!live.has(4)]]);
  return {up:live.has(3),down:live.has(4),v:Array.from({length:10},(_,i)=>live.has(i)?230:zero.has(i)?0:null)};
 }
 const first=conduct(wasUp,wasDown);
 return first.up===wasUp&&first.down===wasDown?first:conduct(first.up,first.down);
}
function measure(v,a,b){
 if(a===null||b===null)return '—';
 if(a===b)return '0,0 V';
 if(v[a]===null||v[b]===null)return 'nicht definiert';
 return Math.abs(v[a]-v[b])+',0 V';
}
const $=id=>document.getElementById(id),L='ABCDEFGHIJK';
const formatTemperature=value=>value.toFixed(1).replace('.',',')+' °C';
const params=new URLSearchParams(location.search);
const order=[7,13];
const nextFault=n=>order[(order.indexOf(n)+1)%order.length];
const names={0:'Ursache wählen …',7:'Einschaltschwimmer B1 schließt nicht',13:'Selbsthaltekontakt K2 (Fahrt ZU) unterbrochen'};
const contextualChoices={
 7:[[101,'Wahlschalter S2 gibt den Auto-Zweig nicht frei'],[7,null],[102,'B2 gibt den Steuerkreis trotz ausreichendem Füllstand nicht frei']],
 13:[[107,'Endschalter ZU öffnet bereits in der Zwischenstellung'],[13,null],[108,'Der Starttaster ZU schließt beim Drücken nicht']]
};
const observations={};
function caseChoices(fault){return (contextualChoices[fault]??[]).map(([id,label])=>[id,label??names[id]]);}
const why={
 7:'Bei vollem Behälter liegen am Eingang von B1 (K) 230 V gegen F an, am Ausgang (H) 0 V. In Hand zieht dasselbe Schütz an. B1 schließt elektrisch nicht, obwohl der Schwimmer betätigt ist.',
 13:'Beim Loslassen des Tasters ZU bleibt die Freigabe am Punkt I erhalten, aber die Spulenspannung an E fällt weg. Der K2-Hilfskontakt übernimmt die Selbsthaltung nicht.'
};
const repairChecks={
 7:'Wähle Auto und Voll. Die Pumpe soll bis Leer laufen und dort abschalten.',
 13:'Tippe kurz auf ZU. K2 soll bis zur Endlage angezogen bleiben und das Tor vollständig zufahren.'
};
let solved=false,repaired=false,heatCall=true,signalTravel=50,signalTarget=50,signalTimer=null;
function stopSignalMotion(){
 if(signalTimer!==null){clearInterval(signalTimer);signalTimer=null;}
}
function advanceSignalGate(){
 if(f!==12){stopSignalMotion();return;}
 const step=Math.min(4,Math.abs(signalTarget-signalTravel));
 signalTravel+=Math.sign(signalTarget-signalTravel)*step;
 gateOpen=signalTravel===100;gateClosed=signalTravel===0;
 if(signalTravel===signalTarget)stopSignalMotion();
 render();
}
function moveSignalGate(target){
 if(f!==12)return;
 signalTarget=target;
 if(signalTravel===signalTarget)stopSignalMotion();
 else if(signalTimer===null)signalTimer=setInterval(advanceSignalGate,120);
 render();
}
const symptoms={
 7:'Bei vollem Behälter startet die Pumpe in Auto nicht. Schalte auf Hand und tippe S1 EIN, um das Abpumpen zu beobachten. Wenn der Behälter leer ist, schaltet B2 ab. Fülle ihn danach erneut und untersuche den Auto-Zweig.',
 13:'Das Hallentor bleibt beim Loslassen von ZU vor der Endlage stehen. Prüfe Start, Selbsthaltung und Endschalter beider Fahrtrichtungen im 230-V-Steuerkreis.'
};
const extraTips={
 7:'Wähle Auto und Voll. Miss K vor und H hinter B1 jeweils gegen F. Vergleiche anschließend mit Hand bei vollem Behälter.',
 13:'Wähle die Zwischenstellung. Setze „ZU zum Messen gedrückt halten“ und miss E gegen F. Entferne den Haken und vergleiche I und E gegen F.'
};
let f=0,s=false,t=false,k=false,temp=18.9,operation='Auto',level='Leer',gateOpen=false,gateClosed=false,lampTest=false,driveCommand='',driveUp=false,driveDown=false,gateHealthy=false,travel=50,travelTimer=null,drivePulse=null,driveStopTimer=null,probe=[null,5],side=0,count=0,tries=0,last='',measured=false;
$('dots').innerHTML=[[145,30],[145,105],[145,185],[145,210],[145,287],[145,320],[145,434]].map(([x,y])=>'<circle cx="'+x+'" cy="'+y+'" r="3.6" fill="#203645"/>').join('');
let pumpVolume=0,pumpTimer=null;
function setPumpVolume(value){
 pumpVolume=Math.max(0,Math.min(100,value));
 level=pumpVolume===0?'Leer':pumpVolume===100?'Voll':'Mittelstand';
 tank.value=level;
}
function advancePump(){
 if(f!==7||!k)return;
 setPumpVolume(pumpVolume-4);
 render();
}
function updatePumpMotion(){
 if(f===7&&k&&pumpVolume>0){
  if(pumpTimer===null)pumpTimer=setInterval(advancePump,140);
 }else if(pumpTimer!==null){clearInterval(pumpTimer);pumpTimer=null;}
}
function renderPump(){
 $('pump-fill').setAttribute('style','height:'+pumpVolume+'%');
 $('pump-vessel').setAttribute('aria-valuenow',String(pumpVolume));
 $('pump-percent').textContent=pumpVolume+' %';
 const line=k?'Pumpe läuft · Behälter leert sich':pumpVolume===0?'Pumpe steht · Mindestniveau erreicht':'Pumpe steht · Füllstand bleibt gleich';
 if($('pump-motion').textContent!==line)$('pump-motion').textContent=line;
 updatePumpMotion();
}
let activePoints=benchBasePoints;
function drawBench(){
 const extension=benchDiagrams[f];
 const top=extension?.top??0,width=extension?.width??400,bottom=extension?.bottom??460;
 const plan=$('plan');
 plan.setAttribute('viewBox','0 '+top+' '+width+' '+(bottom-top));
 plan.setAttribute('data-expanded',(top||bottom!==460)?'yes':'no');
 plan.setAttribute('style','--diagram-ratio: '+width+'/'+(bottom-top));
 $('feed-legend').textContent=top?'L′':'L';
 $('extra-plan').innerHTML=extension?.svg??'';
 $('plan-caption').textContent='Live-Schaltbild: Kontaktstellung sichtbar · verdeckte Fehler durch Messen finden.';
 $('base-circuit').setAttribute('display',extension?.replaceBase?'none':'inline');
 activePoints=[...(extension?.base??benchBasePoints),...(extension?.points??[])];
 $('point-legend').textContent='Messpunkte A–'+L[activePoints.length-1]+' antippen';
 $('points').innerHTML=activePoints.map(([x,y,name],i)=>'<g class="terminal" role="button" aria-label="Messpunkt '+L[i]+': '+name+'" tabindex="0" id="p'+i+'" transform="translate('+x+' '+y+')"><circle r="14"/><text text-anchor="middle" y="5">'+L[i]+'</text><circle class="hit" fill-opacity="0" pointer-events="all" r="'+(i<6?26:23)+'"/></g>').join('');
 for(let i=0;i<activePoints.length;i++){
  const p=$('p'+i);
  p.onclick=()=>{
   probe[side]=i;side=1-side;
   render();
  };
  p.onkeydown=e=>{if(['Enter',' '].includes(e.key)){e.preventDefault();p.onclick()}};
 }
}
function setBlade(el,d,closed){el.setAttribute('d',d);el.setAttribute('data-closed',String(closed));}
function render(){
 if(f===11){
  if(!repaired)heatCall=temp<19;
  else if(temp<=18.5)heatCall=true;
  else if(temp>=19.5)heatCall=false;
  const label=formatTemperature(temp);
  $('regulator-value').textContent=label;
  regulator.setAttribute('aria-valuetext',label);
 }
 if(f===7){
  const line='B1 Einschaltschwimmer: '+sensorState(level==='Voll')+' · B2 Mindestniveau: '+(level!=='Leer'?'freigegeben':'gesperrt')+(repaired?' · B1 im Vergleich instand gesetzt':'');
  if($('pump-sensor').textContent!==line)$('pump-sensor').textContent=line;
 }
 const m=f===13?gateDriveModel(gateOpen,gateClosed,t,driveCommand,driveUp,driveDown,gateHealthy||repaired):
  f===12?gateSignalModel(gateOpen,gateClosed,t,lampTest,repaired):
  settle(f,s,t,k,temp,operation,level,lampTest,gateClosed,repaired,heatCall);
 if(f===12){
  $('signal-opening').value=signalTravel;
  $('signal-panel').setAttribute('style','transform:translateY(-'+signalTravel+'%)');
  for(const [id,message] of [
   ['gate-position',signalTimer!==null?(signalTarget===100?'Tor fährt AUF':'Tor fährt ZU'):gateOpen?'Endlage AUF · Tor offen':gateClosed?'Endlage ZU · Tor geschlossen':'Tor steht zwischen den Endlagen'],
   ['gate-open-status','B1 AUF: '+sensorState(gateOpen)+' · K2 '+(m.k2?'angezogen':'abgefallen')],
   ['gate-close-status','B2 ZU: '+sensorState(gateClosed)+' · K3 '+(m.k3?'angezogen':'abgefallen')],
   ['gate-lamp-status','H1 „Tor geschlossen“: '+(m.lamp?'leuchtet'+(lampTest?' (Lampentest aktiv)':''):'aus')]
  ])if($(id).textContent!==message)$(id).textContent=message;
  for(const [id,on] of [['gate-open-status',m.k2],['gate-close-status',m.k3],['gate-lamp-status',m.lamp]]){
   $(id).classList.toggle('signal-on',on);
  }
 }
 if(f===13){
  driveUp=m.up;driveDown=m.down;k=false;
  $('drive-limit-status').textContent='B1 AUF: '+sensorState(gateOpen)+' · B2 ZU: '+sensorState(gateClosed);
  $('drive-travel').textContent=(gateOpen?'Endlage AUF':gateClosed?'Endlage ZU':driveUp?'Tor fährt AUF':driveDown?'Tor fährt ZU':'Tor steht')+' · '+travel+' % offen';
  $('gate-opening').value=travel;
  $('gate-panel').setAttribute('style','transform:translateY(-'+travel+'%)');
  updateGateMotion();
 }else k=m.k;
 if(f===7)renderPump();
 // The blades depict the observable actuation; hidden electrical faults are diagnosed by measurement.
 setBlade($('offblade'),t?'M145 161L122 153':'M145 161L133 141',!t);
 setBlade($('blade'),makeBlade(145,267,229,s),s);
 setBlade($('aux'),makeBlade(280,267,229,k),k);
 const contacts={auto:operation==='Auto',hand:operation==='Hand',tank:level==='Voll',dry:level!=='Leer',stop:!t,start:s,thermo:heatCall,gateOpen,gateClosed,gateRelay:!!m.k3,lampTest,aux:k,limitUp:!gateOpen,limitDown:!gateClosed,lockUp:!driveDown,lockDown:!driveUp,driveUp:driveCommand==='up',driveDown:driveCommand==='down',holdUp:driveUp,holdDown:driveDown};
 for(const blade of $('extra-plan').querySelectorAll('[data-live-contact]')){
  const {liveContact,x,low,high,kind}=blade.dataset;
  const closed=Boolean(contacts[liveContact]);
  const n=Number(x),y=Number(low);
  setBlade(blade,kind==='break'?'M'+n+' '+y+'L'+(n-(closed?12:19))+' '+(y-(closed?16:8)):makeBlade(n,y,Number(high),closed),closed);
 }
 $('plan').setAttribute('class',f===13?driveUp?'drive-up-on':driveDown?'drive-down-on':'':f===12?[m.k2?'signal-k2':'',m.k3?'signal-k3':'',m.lamp?'signal-h1':''].filter(Boolean).join(' '):k?'on':'');
 $('state').textContent=f===13?(driveUp?'● K1 · Fahrt AUF':driveDown?'● K2 · Fahrt ZU':'○ Beide Schütze abgefallen'):(k?'● K1 angezogen':'○ K1 abgefallen');$('state').className=k||driveUp||driveDown?'lit':'';
 $('drive-up').setAttribute('aria-pressed',String(driveCommand==='up'));
 $('drive-down').setAttribute('aria-pressed',String(driveCommand==='down'));
 $('start').setAttribute('aria-pressed',String(s));$('stop').setAttribute('aria-pressed',String(t));
 $('switch-status').textContent=(f===11||f===12||f===13?'':'S1 EIN: '+sensorState(s)+' · ')+'S0 AUS: '+sensorState(t)+(f===12?' · H1: '+(k?'leuchtet':'aus'):'');
 const [a,b]=probe, pair=(L[a]||'–')+' / '+(L[b]||'–'), complete=a!==null&&b!==null;
 const value=measure(m.v,a,b);
 if(complete&&a!==b&&value!=='nicht definiert')measured=true;
 $('reading').textContent=value==='nicht definiert'?'frei':value;$('mini').textContent=pair+'  '+$('reading').textContent;
 $('red').textContent='🔴 V · '+(L[a]||'–');$('black').textContent='⚫ COM · '+(L[b]||'–');
 for(const [id,active] of [['red',side===0],['black',side===1]]){
  $(id).classList.toggle('active',active);$(id).setAttribute('aria-pressed',String(active));
 }
 $('guide').textContent=value==='nicht definiert'?'Ein Messpunkt hat kein definiertes Potenzial.':(side?'Schwarze':'Rote')+' Spitze: Messpunkt antippen.';
 for(let i=0;i<activePoints.length;i++)$('p'+i).setAttribute('class','terminal '+(a===i?'rot ':'')+(b===i?'com':''));
 const line=pair+' · '+value+' · '+(t?'AUS gedrückt':f===13&&driveCommand?driveCommand==='up'?'AUF gedrückt':'ZU gedrückt':s?'EIN gedrückt':'losgelassen')+(f===11?' · '+formatTemperature(temp):f===7?' · '+operation+' / '+level:f===12||f===13?' · '+(lampTest?'Lampentest EIN':gateClosed?'Tor ZU':gateOpen?'Tor AUF':'Zwischenstellung'):'')+(repaired?' · Nach Reparatur':'');
 if(complete&&last!==line){last=line;const p=document.createElement('div');p.textContent=++count+'  '+line;$('log').prepend(p);if($('log').children.length>12)$('log').lastChild.remove()}
}
$('red').onclick=()=>{side=0;render()};$('black').onclick=()=>{side=1;render()};$('swap').onclick=()=>{probe.reverse();side=1-side;render()};
$('clear').onclick=()=>{probe=[null,5];side=0;last='';count=0;measured=false;$('log').textContent='';render()};
const pressInputs={
 start:{pointers:new Set(),keys:new Set()},
 stop:{pointers:new Set(),keys:new Set()}
};
function resetInputs(){
 for(const input of Object.values(pressInputs)){input.pointers.clear();input.keys.clear()}
}
function readInputs(){
 s=$('hold').checked||pressInputs.start.pointers.size>0||pressInputs.start.keys.size>0;
 t=pressInputs.stop.pointers.size>0||pressInputs.stop.keys.size>0;
 render();
}
for(const [id,input] of Object.entries(pressInputs)){
 const b=$(id);
 b.onpointerdown=e=>{
  if(e.button!==0)return;
  if(id==='stop'&&f===13)stopGateCommand();
  b.setPointerCapture(e.pointerId);
  input.pointers.add(e.pointerId);readInputs();
 };
 const release=e=>{if(input.pointers.delete(e.pointerId))readInputs()};
 b.onpointerup=b.onpointercancel=b.onlostpointercapture=release;
 b.onkeydown=e=>{
  if(![' ','Enter'].includes(e.key))return;
  e.preventDefault();if(!e.repeat){if(id==='stop'&&f===13)stopGateCommand();input.keys.add(e.key);readInputs()}
 };
 b.onkeyup=e=>{
  if(![' ','Enter'].includes(e.key))return;
  e.preventDefault();input.keys.delete(e.key);readInputs();
 };
 b.onblur=()=>{input.keys.clear();readInputs()};
 b.oncontextmenu=e=>e.preventDefault();
}
const position=$('drive-position'),driveHold=$('drive-hold'),driveMode=$('drive-mode');
function stopGateCommand(){
 if(drivePulse!==null){clearTimeout(drivePulse);drivePulse=null;}
 driveCommand='';driveHold.checked=false;
}
function setGatePosition(value){
 travel=Math.max(0,Math.min(100,value));
 gateOpen=travel===100;gateClosed=travel===0;
 position.value=gateOpen?'open':gateClosed?'closed':'middle';
}
function advanceGate(){
 if(f!==13||(!driveUp&&!driveDown))return;
 setGatePosition(travel+(driveUp?4:-4));
 render(); // End switches operate as the simulated tor reaches its limits.
}
function updateGateMotion(){
 if(driveUp||driveDown){
  if(travelTimer===null)travelTimer=setInterval(advanceGate,120);
 }else if(travelTimer!==null){clearInterval(travelTimer);travelTimer=null;}
}
position.onchange=()=>{
 const next=position.value;
 stopGateCommand();driveUp=driveDown=false;
 setGatePosition(next==='open'?100:next==='closed'?0:50);
 $('drive-notice').textContent='';render();
};
function commandGate(command,held=false){
 if(f!==13)return;
 const blocked=t||(command==='up'?(driveDown||gateOpen):(driveUp||gateClosed));
 if(blocked){
  if(held)driveHold.checked=false;
  $('drive-notice').textContent=t?'S0 ist gedrückt.':driveUp||driveDown?'Erst AUS drücken, dann die Richtung wechseln.':'Die Endlage in dieser Richtung ist bereits erreicht.';
  return;
 }
 stopGateCommand();driveHold.checked=held;driveCommand=command;
 $('drive-notice').textContent='';render();
 if(!held)drivePulse=setTimeout(()=>{
  drivePulse=null;driveCommand='';
  if(f===13)render();
 },420);
}
$('drive-up').onclick=()=>commandGate('up');
$('drive-down').onclick=()=>commandGate('down');
$('drive-stop').onclick=()=>{
 if(f!==13)return;
 stopGateCommand();if(driveStopTimer!==null)clearTimeout(driveStopTimer);
 t=true;driveUp=driveDown=false;$('drive-notice').textContent='';render();
 driveStopTimer=setTimeout(()=>{driveStopTimer=null;if(f===13){t=false;render();}},300);
};
driveHold.onchange=()=>{
 if(driveHold.checked)commandGate('down',true);
 else{stopGateCommand();render();}
};
driveMode.onchange=()=>{
 const healthy=driveMode.value==='soll';
 init(13,healthy);
 const next=new URLSearchParams(location.search);
 next.set('fall','13');next.set('tor',healthy?'soll':'fehler');
 history.replaceState(null,'',location.pathname+'?'+next);
};
window.addEventListener('blur',()=>{resetInputs();stopGateCommand();if(f===13)driveUp=driveDown=false;readInputs()});
$('hold').onchange=readInputs;
const regulator=$('regulator-temperature'),mode=$('pump-operation'),tank=$('pump-level');
const lampSwitch=$('gate-test');
const sensorState=on=>on?'betätigt':'nicht betätigt';
$('signal-up').onclick=()=>moveSignalGate(100);
$('signal-down').onclick=()=>moveSignalGate(0);
lampSwitch.onchange=()=>{lampTest=lampSwitch.checked;render()};
mode.onchange=()=>{operation=mode.value;k=false;render()};
tank.onchange=()=>{setPumpVolume(tank.value==='Voll'?100:tank.value==='Mittelstand'?50:0);render()};
regulator.oninput=()=>{temp=Number(regulator.value);render()};
function init(n,healthy=false){
 if(!order.includes(n))n=13;
 f=n;resetInputs();s=t=k=driveUp=driveDown=false;stopGateCommand();
 solved=repaired=false;heatCall=true;
 $('repair').hidden=true;$('repair').disabled=false;
 $('repair-state').hidden=true;$('repair-steps').hidden=true;
 if(driveStopTimer!==null){clearTimeout(driveStopTimer);driveStopTimer=null;}
 updateGateMotion();tries=0;
 gateHealthy=n===13&&healthy;
 driveMode.value=gateHealthy?'soll':'fehler';travel=50;$('drive-notice').textContent='';

 temp=18.9;regulator.value='18.9';$('regulator').hidden=n!==11;
 operation=mode.value='Auto';setPumpVolume(n===7?100:0);updatePumpMotion();$('pump-controls').hidden=n!==7;
 stopSignalMotion();signalTravel=signalTarget=50;
 gateOpen=gateClosed=lampTest=false;lampSwitch.checked=false;$('gate-controls').hidden=n!==12;
 $('hold').checked=false;position.value='middle';$('gate-drive').hidden=n!==13;
 $('case-context').hidden=![7,11,12,13].includes(n);
 $('drive-up').hidden=$('drive-down').hidden=$('drive-hold-wrap').hidden=n!==13;
 $('onboard-controls').hidden=n===13;
 $('start').hidden=$('start-hold').hidden=[11,12,13].includes(n);
 $('case-number').textContent=gateHealthy?'Torsteuerung · Sollbetrieb':n?'Fehlerfall '+(order.indexOf(n)+1)+' von '+order.length:'Steuerungstechnik · Übungsmodus';
 $('case-name').textContent=({7:'Pumpensteuerung',11:'Heizungsregelung',12:'Hallentor: Endlagenmeldung',13:'Hallentor: Fahrsteuerung'})[n]||'Schütz mit Selbsthaltung';
 $('board-title').textContent='Steuerstromkreis · 230 V~';
 $('answer').innerHTML=[[0,names[0]],...caseChoices(n)].map(([value,label])=>'<option value="'+value+'">'+label+'</option>').join('');
 $('meter-log').open=false;
 drawBench();$('clear').onclick();
 $('task').textContent=gateHealthy?'Sollbetrieb: Tippe auf AUF oder ZU. Das Tor fährt selbstständig bis zur gewählten Endlage. Für einen Richtungswechsel zuerst AUS drücken.':f?'Kundenauftrag · '+symptoms[f]+' Finde den einzelnen Fehler im Steuerkreis.' :'';
 $('mode').textContent=f?'Zurück zum Üben':'Fehlersuche starten';
 $('heading').textContent=gateHealthy?'Sollbetrieb prüfen':f?'Deine Diagnose':'Selbsthaltung testen';
 $('diagnosis-method').textContent=observations[f]?'Beobachten reicht. '+observations[f]+' Messen ist freiwillig.':'Messung erforderlich. Nutze das Multimeter, um die Ursache einzugrenzen.';
 $('practice').hidden=!!f;$('quiz').hidden=!f||gateHealthy;$('gate-reference').hidden=!gateHealthy;$('answer').value='0';$('hint').hidden=true;$('feedback').textContent='';$('check').disabled=$('answer').disabled=false;$('next-fault').hidden=true;
}
function go(n){
 init(n,n===13);
 history.replaceState(null,'',location.pathname+'?fall='+n);
}
$('new').onclick=()=>{go(nextFault(f));$('task').focus()};
$('next-fault').onclick=()=>{go(nextFault(f));$('task').focus()};
$('mode').hidden=true;
$('tip').onclick=()=>{$('hint').hidden=false;$('hint').textContent=observations[f]||extraTips[f]||'Halte S1 im Modell gedrückt. Vergleiche B, C, D und E jeweils mit F. Beobachte K1 auch beim Loslassen.'};
$('check').onclick=()=>{if(!f||gateHealthy||solved)return;const a=+$('answer').value,r=$('feedback');r.className='bad';
if(!a){r.textContent='Wähle eine Ursache aus.';return}
if(!observations[f]&&!measured){r.textContent='Hier ist eine Messung nötig. Wähle zwei unterschiedliche Messpunkte, an denen das Multimeter einen Messwert liefert.';return}
if(a!==f){tries++;r.textContent='Das passt noch nicht. Vergleiche deine Vermutung mit dem Messprotokoll.';return}
solved=true;r.className='';r.textContent='Richtig! '+why[f]+' Fehlversuche: '+tries+'.';$('check').disabled=$('answer').disabled=true;
$('next-fault').hidden=false;
$('repair').hidden=false;
$('repair').focus()};
$('repair').onclick=()=>{
 if(!solved||repaired)return;
 repaired=true;resetInputs();$('hold').checked=false;s=t=k=false;
 if(f===12)lampSwitch.checked=lampTest=false;
 if(f===13){
  stopGateCommand();driveUp=driveDown=false;
  if(driveStopTimer!==null){clearTimeout(driveStopTimer);driveStopTimer=null;}
  $('drive-notice').textContent='';
 }
 $('repair').hidden=true;$('repair').disabled=true;
 $('repair-state').hidden=false;$('repair-steps').hidden=false;
 $('repair-steps').textContent='Funktionsprüfung: '+repairChecks[f];
 $('heading').textContent='Funktionsprüfung nach Reparatur';
 $('task').textContent=repairChecks[f];
 render();$('task').focus();
};
const preset=params.get('fall')==='7'?7:13;
init(preset, preset===13&&params.get('tor')!=='fehler');

// Keep the end of the page and focused controls clear of the mobile meter dock.
if(typeof ResizeObserver==='function'){
 const dock=$('meter-panel');
 const reserve=()=>document.documentElement.style.setProperty('--bench-meter-height',Math.ceil(dock.getBoundingClientRect().height)+'px');
 new ResizeObserver(reserve).observe(dock);
 reserve();
}
