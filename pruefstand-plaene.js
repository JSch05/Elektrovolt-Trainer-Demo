// Nominal circuit paths. The injected electrical fault is not drawn into the plan.
const benchBasePoints=[
 [203,30,'Eingang vor F1'],[203,105,'nach F1'],[203,185,'nach S0'],
 [91,287,'nach S1'],[203,320,'an A1 von K1'],[203,434,'Neutralleiter N']
];
const makeBlade=(x,low,high,closed)=>'M'+x+' '+low+'L'+(closed?x:x-12)+' '+high;
const drawBranch=(x,low,id,{closed=false}={})=>'<path data-live-contact="'+id+'" data-x="'+x+'" data-low="'+low+'" data-high="'+(low-25)+'" data-closed="'+closed+'" d="'+makeBlade(x,low,low-25,closed)+'"/>';
const breakContact=(x,low,id)=>'<path d="M'+x+' '+(low-25)+'v9h-12"/><path data-live-contact="'+id+'" data-kind="break" data-x="'+x+'" data-low="'+low+'" data-high="'+(low-25)+'" data-closed="true" d="M'+x+' '+low+'l-12 -16"/>';
const nodeDot=(x,y)=>'<circle cx="'+x+'" cy="'+y+'" r="3" class="junction"/>';
const tag=(x,y,value,cls='component-label')=>'<text x="'+x+'" y="'+y+'" class="'+cls+'">'+value+'</text>';
const inputs=(points)=>points.map(([x,y])=>nodeDot(x,y)).join('');
const terminals=(points)=>points.map(([x,y])=>'<circle class="external-terminal" cx="'+x+'" cy="'+y+'" r="3.4"/>').join('');
const a2={points:[[84,417,'Spulenanschluss A2 vor der N-Rückleitung']],svg:'<path d="M145 417H84"/>'+nodeDot(145,417)};
// Shared definitions: each pump contact drives both one symbol and one edge in the simulation.
const pumpContactDefs=[
 {id:'stop',x:89,y:171,from:1,to:2,kind:'break',label:'-S0 AUS',lx:19,ly:143,term:['11','12']},
 {id:'dry',x:89,y:254,from:2,to:8,label:'-B2 Minimum',lx:105,ly:245,term:['13','14']},
 {id:'hand',x:250,y:333,from:8,to:9,label:'-S2 HAND',lx:265,ly:323,term:['23','24']},
 {id:'auto',x:451,y:333,from:8,to:6,label:'-S2 AUTO',lx:466,ly:323,term:['13','14'],closed:true},
 {id:'start',x:197,y:421,from:9,to:3,label:'-S1 EIN',lx:115,ly:411,term:['13','14']},
 {id:'aux',x:303,y:421,from:9,to:4,label:'-K1',lx:317,ly:409,term:['13','14']},
 {id:'tank',x:406,y:421,from:10,to:7,label:'-B1 EIN',lx:428,ly:413,term:['13','14']},
 {id:'aux',x:510,y:421,from:10,to:7,label:'-K1',lx:525,ly:409,term:['23','24']}
];
const pumpFixedEdges=[[0,1],[3,4],[6,10],[7,4]];
function pumpEdges(states){
 return [...pumpFixedEdges.map(([from,to])=>[from,to,true]),...pumpContactDefs.map(c=>[c.from,c.to,Boolean(states[c.id])])];
}
const pumpDiagram={
 width:588,bottom:562,replaceBase:true,
 base:[[145,44,'vor F1'],[145,119,'nach F1'],[145,200,'nach S0, vor Trockenlaufschutz B2'],
       [145,447,'nach S1 im Handzweig'],[375,484,'vor der K1-Spule'],[375,538,'Neutralleiter N']],
 points:[[542,350,'nach Wahlschalter S2 im Autozweig'],[465,448,'nach Füllstandsschalter B1'],
         [145,274,'nach Trockenlaufschutz B2'],[313,350,'nach Wahlschalter S2 im Handzweig'],
         [375,383,'direkt vor dem Einschaltschwimmer B1']],
 svg:tag(23,21,'Pumpensteuerung · 230 V~','plan-title')+
   tag(23,36,'-X1:1 L','plan-note')+tag(23,556,'-X1:2 N','plan-note')+
   tag(174,89,'1 · Gemeinsame Freigabe','plan-note')+tag(171,292,'2 · Hand','plan-title')+tag(371,292,'3 · Auto','plan-title')+
   '<path d="M22 44H89V146M89 171V229M89 254V274H451V308M250 274V308M250 333V372M197 396V372H303V396M451 333V372M406 396V372H510V396M197 421V465H510V421M303 421V465M406 421V465M331 465V494M331 524V538H22"/>'+
   '<rect x="80" y="62" width="18" height="32"/>'+tag(103,82,'-F1')+
   pumpContactDefs.map(c=>(c.kind==='break'?breakContact(c.x,c.y,c.id):drawBranch(c.x,c.y,c.id,{closed:c.closed}))
    +tag(c.lx,c.ly,c.label,'plan-note')+tag(c.x+7,c.y-26,c.term[0],'terminal-no')+tag(c.x+7,c.y+5,c.term[1],'terminal-no')).join('')+
   '<path class="mechanical" d="M62 155H77"/><path d="M62 148V162"/>'+
   '<rect class="coil-symbol" x="306" y="494" width="50" height="30"/>'+tag(265,514,'-K1')+
   tag(286,489,'A1','terminal-no')+tag(286,532,'A2','terminal-no')+
   '<path d="M89 44H145M89 119H145M89 200H145M89 274H145M197 447H145M331 484H375M331 538H375M451 350H542M406 448H465M250 350H313M406 383H375"/>'+
   inputs([[89,44],[89,119],[89,200],[89,274],[250,274],[250,350],[250,372],[197,447],
    [303,465],[331,465],[331,484],[331,538],[451,350],[451,372],[406,383],[406,448],[406,465]])+
   terminals([[22,44],[22,538]])
};
// Functional 230-V training circuit; no motor circuit or protective-device design.
const gateDriveContacts=[
 {id:'stop',x:94,y:150,ends:[1,2],nc:true,tag:'-S0 AUS',lx:27,ly:137,term:[11,12]},
 {id:'limitUp',x:207,y:248,ends:[2,6],nc:true,tag:'-B1 AUF',lx:125,ly:231,term:[11,12]},
 {id:'limitDown',x:428,y:248,ends:[2,7],nc:true,tag:'-B2 ZU',lx:445,ly:231,term:[11,12]},
 {id:'lockUp',x:207,y:311,ends:[6,9],nc:true,tag:'-K2',lx:155,ly:297,term:[21,22]},
 {id:'lockDown',x:428,y:311,ends:[7,8],nc:true,tag:'-K1',lx:445,ly:297,term:[21,22]},
 {id:'driveUp',x:166,y:399,ends:[9,3],tag:'-S1 AUF',lx:95,ly:387,term:[13,14]},
 {id:'holdUp',x:267,y:399,ends:[9,3],tag:'-K1',lx:279,ly:387,term:[13,14]},
 {id:'driveDown',x:387,y:399,ends:[8,4],tag:'-S2 ZU',lx:309,ly:387,term:[13,14]},
 {id:'holdDown',x:488,y:399,ends:[8,4],tag:'-K2',lx:501,ly:387,term:[13,14]}
];
function gateDriveEdges(states){
 return [[0,1,true],...gateDriveContacts.map(c=>[c.ends[0],c.ends[1],Boolean(states[c.id])])];
}
const gateDriveDiagram={
 width:560,bottom:540,replaceBase:true,
 base:[[145,40,'L vor F1'],[145,99,'nach F1'],[145,170,'nach S0: Freigabe für beide Richtungen'],
  [116,434,'A1 der Spule K1 AUF'],[516,434,'A1 der Spule K2 ZU'],[316,511,'Neutralleiter N']],
 points:[[154,264,'nach Endschalter B1 AUF'],[481,264,'nach Endschalter B2 ZU'],[481,329,'nach K1-Verriegelung im ZU-Zweig'],[154,329,'nach K2-Verriegelung im AUF-Zweig']],
 svg:tag(23,22,'Hallentor · Fahrsteuerung 230 V~','plan-title')+tag(24,56,'-X1:1 L','plan-note')+tag(24,530,'-X1:2 N','plan-note')+
  '<path d="M22 40H94V125M94 150V197H428V223M207 197V223M207 248V286M428 248V286M207 311V349M428 311V349M166 374V349H267V374M387 374V349H488V374M166 399V434H267V399M387 399V434H488V399M207 434V453M428 434V453M207 482V511H22M428 482V511H207"/>'+
  '<rect x="85" y="58" width="18" height="27"/>'+tag(109,77,'-F1')+
  tag(177,190,'Fahrt AUF','plan-title')+tag(397,190,'Fahrt ZU','plan-title')+
  gateDriveContacts.map(c=>(c.nc?breakContact(c.x,c.y,c.id):drawBranch(c.x,c.y,c.id))
   +tag(c.lx,c.ly,c.tag,'plan-note')+tag(c.x+7,c.y-26,c.term[0],'terminal-no')+tag(c.x+7,c.y+7,c.term[1],'terminal-no')).join('')+
  '<rect id="drive-coil-up" class="coil-symbol" x="186" y="453" width="42" height="29"/><rect id="drive-coil-down" class="coil-symbol" x="407" y="453" width="42" height="29"/>'+
  tag(153,472,'-K1')+tag(374,472,'-K2')+
  [207,428].map(x=>tag(x+9,450,'A1','terminal-no')+tag(x+9,492,'A2','terminal-no')).join('')+
  '<path d="M94 40H145M94 99H145M94 170H145M207 264H154M428 264H481M207 329H154M428 329H481M166 434H116M488 434H516"/>'+
  inputs([[94,40],[94,99],[94,170],[207,197],[207,264],[428,264],[207,329],[428,329],[207,349],[428,349],[166,434],[207,434],[428,434],[488,434],[207,511],[428,511]])+
  terminals([[22,40],[22,511]])
};
const benchDiagrams={
 7:pumpDiagram,
 13:gateDriveDiagram
};
