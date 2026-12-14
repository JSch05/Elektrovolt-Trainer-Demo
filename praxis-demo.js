const $=id=>document.getElementById(id);
let entry,stage=0,solved=false,lastReason="",followup="",closing="";
const id=Number(new URLSearchParams(location.search).get('lf')||'1');
function judge(chosen){
 const step=entry.steps[stage], n=step.numeric;
 if(n){
  const value=String(chosen).trim();
  if(!/^\d{1,8}(?:[.,]\d{1,4})?$/.test(value))return {correct:false,reason:'Gib nur die Zahl mit Komma oder Punkt ein. Die Einheit steht am Feld.'};
  const correct=Math.abs(Number(value.replace(',','.'))-n.value)<=(n.digits===2?0.011:1e-8);
  return {correct,reason:correct?n.reason:n.retry,closing:correct&&stage===entry.steps.length-1?entry.closing:undefined};
 }
 const answer=step.choices[Number(chosen)];
 return {...answer,nextEvidence:answer.correct&&stage===2?entry.followup:undefined,closing:answer.correct&&stage===entry.steps.length-1?entry.closing:undefined};
}
function setStep({focus=true}={}){
 solved=false;
 const step=entry.steps[stage];
 const label=['Vorgehen','Ersten Befund beurteilen','Gezielt nachprüfen','Befund und Abschluss'][stage];
 $('progress').textContent=step.numeric?'Rechenschritt '+(stage+1)+' von '+entry.steps.length:'Entscheidung '+(stage+1)+' von '+entry.steps.length+' · '+label;
 $('evidence').hidden=!step.numeric&&stage===0;
 $('evidence').textContent=step.numeric?entry.evidence:stage===0?'':stage===3?'Ergebnis der Nachprüfung: '+followup:entry.evidence;
 $('prompt').textContent=step.prompt;
 if(step.numeric){
  const label=document.createElement('label'), input=document.createElement('input'), help=document.createElement('details'), summary=document.createElement('summary'), hint=document.createElement('p');
  label.htmlFor='numeric-answer'; label.textContent=step.numeric.unit?'Ergebnis in '+step.numeric.unit:'Ergebnis (ohne Einheit)';
  input.id='numeric-answer';input.name='value';input.type='text';input.inputMode=step.numeric.digits?'decimal':'numeric';input.maxLength=18;input.autocomplete='off';
  input.placeholder=step.numeric.digits?step.numeric.digits+' Nachkommastelle'+(step.numeric.digits===1?'':'n'):'Ganze Zahl';
  label.append(input);
  help.className='calculation-hint';summary.textContent='Formel oder Tipp';hint.textContent=step.numeric.hint;
  help.append(summary,hint);
  $('options').replaceChildren(label,help);
 }else $('options').replaceChildren(...step.choices.map((choice,i)=>{
  const label=document.createElement('label');
  label.className='option';
  const radio=document.createElement('input');
  radio.type='radio';radio.name='choice';radio.value=i;
  const text=document.createElement('span');text.textContent=choice.label;
  label.append(radio,text);return label;
 }));
 $('feedback').textContent='';$('feedback').className='';
 $('next').hidden=true;$('next').textContent=stage===entry.steps.length-1?'Auftrag abschließen':step.numeric?'Zum nächsten Rechenschritt':['Befund ansehen','Zur Nachprüfung','Ergebnis der Nachprüfung ansehen'][stage];
 if(focus)$('prompt').focus();
}
function lock(value){ $('answer-form').querySelector('fieldset').disabled=value;$('answer-form').querySelector('button').disabled=value; }
$('answer-form').addEventListener('submit',async e=>{
 e.preventDefault();if(solved)return;
 const numeric=Boolean(entry.steps[stage].numeric);
 const chosen=new FormData(e.currentTarget).get(numeric?'value':'choice');
 if(chosen===null||String(chosen).trim()===''){$('feedback').className='bad';$('feedback').textContent=numeric?'Gib zuerst dein Ergebnis ein.':'Wähle zuerst eine Antwort.';return}
 lock(true);
 try{
  const choice=judge(chosen);
  $('feedback').className=choice.correct?'good':'bad';
  $('feedback').textContent=(choice.correct?'Richtig. ':'Noch nicht. ')+choice.reason;
  if(choice.correct){lastReason=choice.reason;followup=choice.nextEvidence??followup;closing=choice.closing??closing;solved=true;$('next').hidden=false;$('next').focus();}
  else lock(false);
 }catch{$('feedback').className='bad';$('feedback').textContent='Antwort konnte nicht geprüft werden. Prüfe gegebenenfalls deine Anmeldung.';lock(false)}
});
$('next').addEventListener('click',()=>{
 if(!solved)return;
 if(stage+1<entry.steps.length){stage++;lock(false);setStep();return}
 $('decision').hidden=true;$('done').hidden=false;
 $('done-count').textContent=entry.steps.length+' von '+entry.steps.length+(entry.steps[0].numeric?' Rechenschritten gelöst':' Entscheidungen gelöst');
 $('recap').textContent=closing||lastReason;
 $('done-title').focus();
});
$('reset').addEventListener('click',()=>{
 stage=0;lastReason=followup=closing='';$('done').hidden=true;$('decision').hidden=false;lock(false);setStep();
});
async function openCase(){
 entry=demoCases.find(c=>c.id===id);
 if(!entry)throw Error('load');
 $('exercise').replaceChildren(...demoCases.map(v=>new Option('LF '+v.id+' · '+v.title,v.id)));
 $('exercise').value=entry.id;
 document.title=entry.title+' · ElektroTrainer';
 $('case-kicker').textContent='Lernfeld '+entry.id+' · Lernprobe';
 $('case-title').textContent=entry.title;
 $('client').textContent='Auftraggeber: '+entry.client;
 $('quote').textContent=entry.quote;$('goal').textContent=entry.goal;
 if(entry.steps[0].numeric){
  $('formula-link-row').hidden=false;
  $('formula-link').href='./formelsammlung.html#lf'+entry.id;
 }
 if(entry.id===3){
  $('lab').href='./pruefstand.html?fall=7';$('lab').textContent='Pumpensteuerung am Prüfstand';$('lab').hidden=false;
  $('gate-drive-lab').href='./pruefstand.html?fall=13';$('gate-drive-lab').textContent='Torsteuerung am Prüfstand';$('gate-drive-lab').hidden=false;
  $('lab-after').href='./#pruefstand-teaser';$('lab-after').textContent='Zu den virtuellen Prüfständen';$('lab-after').hidden=false;
 }
 if(entry.id<3){$('other').href='./praxis.html?lf='+(entry.id+1);$('other').textContent='Weiter zu LF '+(entry.id+1);}
 $('load-status').hidden=true;$('case-body').hidden=false;lock(false);setStep({focus:false});
}
openCase().catch(()=>{$('load-status').textContent='Der Auftrag ist nicht verfügbar. Öffne ihn über die Lernfeldübersicht.';});
