import '../core/rpc.js';
import {DATENBANK} from '../../verein.config.js';
import {berechneWochenserie} from './wochenserie.js';
const ziel=document.getElementById('quiz-serienzaehler');
const speicher=globalThis.SchiriQuizSessionStore.erstelleSessionSpeicher('schiriQuizSession',{dauerhafterSchluessel:'schiriQuizGemerktesGeraet'});
const rpc=globalThis.SchiriRpc.erstelleRpc({adresse:DATENBANK.adresse,oeffentlicherSchluessel:DATENBANK.oeffentlicherSchluessel});
let version=0,timer,letzte=null;
async function laden(){
 const lauf=++version,person=speicher.lesen();
 if(!ziel)return;
 if(!person?.id||!person.pin||document.body.classList.contains('quiz-gastmodus')){ziel.hidden=true;return;}
 try{
  const {data,error}=await rpc.rpc('meine_wochenserie_mit_joker',{p_schiedsrichter_id:person.id,p_pin:person.pin});
  const aktuell=speicher.lesen();
  if(lauf!==version||aktuell?.id!==person.id||aktuell?.pin!==person.pin||document.body.classList.contains('quiz-gastmodus'))return;
  if(error)throw error;
  letzte=berechneWochenserie(data);const n=letzte.serie;
  ziel.querySelector('[data-serienzahl]').textContent=String(n);
  ziel.setAttribute('aria-label',`${n} ${n===1?'Woche':'Wochen'} in deiner Serie. Details öffnen.`);
  ziel.title=`Deine Wochenserie: ${n}`;ziel.hidden=false;
 }catch{if(lauf===version)ziel.hidden=true;}
}
function vormerken(){clearTimeout(timer);timer=setTimeout(laden,250);}
window.addEventListener('schiri:quiz-zugang',vormerken);
window.addEventListener('pageshow',vormerken);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)vormerken();});
const fortschritt=document.getElementById('fortschritt-text');
if(fortschritt)new MutationObserver(vormerken).observe(fortschritt,{childList:true,characterData:true,subtree:true});
void laden();

// 22.12.2026, Max: Ein Tipp auf die Flamme soll nicht aus dem Quiz springen.
// Stattdessen ein kleines Fenster mit den drei Zahlen; der Link fuehrt
// weiter zur ganzen Serie, wer mehr will.
function zeigeSerie(e){
 if(!letzte||!ziel)return;
 e.preventDefault();
 const el=(t,k,x)=>{const n=document.createElement(t);if(k)n.className=k;if(x!==undefined)n.textContent=x;return n;};
 const d=el('dialog','quiz-serie-dialog');d.setAttribute('aria-labelledby','quiz-serie-titel');
 const kopf=el('div','quiz-konto-kopf'),h=el('h2','','🔥 Deine Wochenserie');h.id='quiz-serie-titel';
 const zu=el('button','quiz-x');zu.type='button';zu.setAttribute('aria-label','Schließen');
 zu.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M6 6l12 12M18 6 6 18"></path></svg>';
 kopf.append(h,zu);
 const zahlen=el('div','quiz-serie-zahlen');
 for(const [z,t] of [[letzte.serie,'in Folge'],[letzte.beste,'längste'],[letzte.abgeschlossen,'geschafft']]){const k=el('div','quiz-serie-zahl');k.append(el('strong','',String(z)),el('span','',t));zahlen.append(k);}
 const mehr=el('a','quiz-serie-mehr','Mehr zu deiner Serie');mehr.href=ziel.href;
 d.append(kopf,zahlen,mehr);document.body.append(d);
 zu.addEventListener('click',()=>d.close());d.addEventListener('click',ev=>{if(ev.target===d)d.close();});
 d.addEventListener('close',()=>{d.remove();ziel.focus();},{once:true});d.showModal();
}
ziel?.addEventListener('click',zeigeSerie);
