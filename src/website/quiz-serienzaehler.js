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
 const wochen=n=>`${n} ${n===1?'Woche':'Wochen'}`;
 const svg=p=>`<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">${p}</svg>`;
 const d=el('dialog','quiz-serie-dialog');d.setAttribute('aria-labelledby','quiz-serie-titel');
 const kopf=el('div','quiz-fenster-kopf'),h=el('h2','','Deine Wochenserie');h.id='quiz-serie-titel';
 const zu=el('button','x-knopf');zu.type='button';zu.setAttribute('aria-label','Wochenserie schließen');
 kopf.append(h,zu);
 // Max 22.12.: drei gleiche Kacheln mit Zahl und einem Wort waren schwer zu
 // lesen. Deshalb: die laufende Serie gross als Satz, darunter zwei Zeilen
 // mit eigenem Symbol und ganzem Begriff.
 const held=el('div','quiz-serie-held');
 held.append(el('span','quiz-serie-flamme','🔥'),el('strong','',String(letzte.serie)),el('span','',`${letzte.serie===1?'Woche':'Wochen'} in Folge`));
 held.firstChild.setAttribute('aria-hidden','true');
 const zeile=(symbol,text,wert)=>{const z=el('div','quiz-serie-zeile');const i=el('span','quiz-serie-symbol');i.innerHTML=svg(symbol);z.append(i,el('span','',text),el('strong','',wert));return z;};
 const rekord=zeile('<path d="M8 4h8v5a4 4 0 0 1-8 0z"></path><path d="M8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M8.5 20h7"></path>','Längste Serie',wochen(letzte.beste));
 const gesamt=zeile('<circle cx="12" cy="12" r="9"></circle><path d="M8 12.5l2.7 2.7L16 9.8"></path>','Insgesamt geschafft',wochen(letzte.abgeschlossen));
 const mehr=el('a','quiz-serie-mehr','Mehr zu deiner Serie');mehr.href=ziel.href;
 d.append(kopf,held,rekord,gesamt,mehr);document.body.append(d);
 zu.addEventListener('click',()=>d.close());d.addEventListener('click',ev=>{if(ev.target===d)d.close();});
 d.addEventListener('close',()=>{d.remove();ziel.focus();},{once:true});d.showModal();
}
ziel?.addEventListener('click',zeigeSerie);
