import { berechneWochenserie } from './wochenserie.js';
import { zeichneAbzeichenSammlung } from './abzeichen-sammlung.js';
import { zeichneJokerVorrat } from './joker-vorrat.js';

const datum = t => new Intl.DateTimeFormat('de-DE',{timeZone:'Europe/Berlin',day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'}).format(new Date(t));
function element(doc,tag,klasse,text) {
  const e=doc.createElement(tag); e.className=klasse; if(text!==undefined)e.textContent=text; return e;
}
export function zeichneWochenserie(ziel,basis,{bereich='alles'}={}) {
  const s=berechneWochenserie(basis), doc=ziel.ownerDocument;
  if(bereich==='sammlung'){
    ziel.replaceChildren(zeichneJokerVorrat(doc,basis),zeichneAbzeichenSammlung(doc,s));
    return s;
  }
  const ueberschrift=element(doc,'h2','b-unter serie-ueberschrift');
  const flamme=element(doc,'span',s.serie>0?'serie-flamme aktiv':'serie-flamme','🔥');flamme.setAttribute('aria-hidden','true');ueberschrift.append(flamme,element(doc,'span','','Wochenserie'));
  const zahlen=element(doc,'div','serie-zahlen');
  for (const [zahl,text] of [[s.serie,'Wochen in Folge'],[s.beste,'Längste Serie'],[s.abgeschlossen,'Wochen vollständig']]) {
    const k=element(doc,'div','meine-kennzahl'); k.append(element(doc,'strong','',String(zahl)),element(doc,'span','',text)); zahlen.append(k);
  }
  const stand=element(doc,'p','serie-stand',s.aktuell
    ? s.aktuell.status==='abgeschlossen' ? 'Diese Woche geschafft.'
      : `Diese Woche ${Math.min(s.aktuell.beantwortet,s.aktuell.fragen_gesamt)} von ${s.aktuell.fragen_gesamt} beantwortet, Zeit bis ${datum(s.aktuell.endet_am)}.`
    : 'Gerade läuft kein Wochenquiz.');
  const teile=[ueberschrift,zahlen,stand];
  const joker=Array.isArray(basis.joker)?basis.joker:[];
  if(bereich==='alles')teile.push(zeichneJokerVorrat(doc,basis));
  for (const r of s.rettungen) {
    const k=element(doc,'div','serie-rettung');
    k.append(element(doc,'h3','',`Woche ${r.bezeichnung} retten`),element(doc,'p','',`${Math.min(r.uebung_richtig,5)} von 5 Übungsfragen richtig, Zeit bis ${datum(r.retten_bis)}.`));
    const fortschritt=doc.createElement('progress'); fortschritt.max=5;fortschritt.value=Math.min(r.uebung_richtig,5);fortschritt.setAttribute('aria-label','Richtige Übungsfragen für die Rettung'); k.append(fortschritt);
    const aktionen=element(doc,'div','serie-aktionen');
    const link=element(doc,'a','serie-link','Zum Quiz und Üben'); link.href='quiz.html#ueben';aktionen.append(link);
    if(Number(basis?.belohnungen?.bestand?.serienjoker??joker.length)>0){
      const knopf=element(doc,'button','serie-neuladen','Joker einsetzen');knopf.type='button';knopf.dataset.jokerRunde=r.runde_id;
      knopf.dataset.jokerTitel=r.bezeichnung;aktionen.append(knopf);
    }
    k.append(aktionen);teile.push(k);
  }
  if(bereich==='alles')teile.push(zeichneAbzeichenSammlung(doc,s));
  const details=element(doc,'details','b-aufklapper serie-regeln'); details.append(element(doc,'summary','','Wie zählt die Serie?'));
  for(const text of [
    'Eine Woche zählt, wenn alle Fragen abschließend beantwortet sind. Richtig oder falsch ist egal, offene Rückfragen zählen noch nicht.',
    'Eine laufende Woche und Wochen ohne Quiz unterbrechen die Serie nicht.',
    'Eine verpasste Woche rettest du in den sieben Tagen danach: mit fünf verschiedenen, richtig beantworteten Übungsfragen oder einem Serienjoker. Der Übungsmodus öffnet sich, sobald die aktuellen Fragen beantwortet sind.',
    'Eine Rettung ändert weder Trefferquote noch Saisonpunkte.',
  ])details.append(element(doc,'p','',text));
  if(s.gerettet)details.append(element(doc,'p','',`${s.gerettet} ${s.gerettet===1?'Woche wurde':'Wochen wurden'} gerettet.`));
  teile.push(details); ziel.replaceChildren(...teile);
  return s;
}

export function erstelleSerienSteuerung({ziel,rpc,anmeldung,bereich='alles'}) {
  let version=0,laedt=false,jokerDialog=null,gezeigt=null;
  const doc=ziel.ownerDocument;
  async function laden(person=anmeldung.lesen()) {
    jokerDialog?.close();
    const lauf=++version;laedt=true;
    // Derselbe Stand bleibt beim Nachladen stehen (sonst blinkt die Seite bei
    // jeder Rückkehr in den Tab und ein offenes Fenster geht verloren).
    const schluessel=person?`${person.id}:${person.pin}`:null,bleibt=!!person&&gezeigt?.schluessel===schluessel;
    if(!bleibt){gezeigt=null;ziel.replaceChildren();}
    ziel.hidden=!person;
    ziel.removeAttribute('aria-busy');
    if(!person){laedt=false;return;}
    ziel.setAttribute('aria-busy','true');
    if(!bleibt)ziel.append(element(doc,'p','serie-stand','Wird geladen …'));
    let data,error;
    // Enthält weiterhin die Daten von meine_wochenserie_basis, ergänzt um eigene Joker.
    try {
      const parameter={p_schiedsrichter_id:person.id,p_pin:person.pin};
      const [serie,sammlung]=await Promise.all([
        rpc.rpc('meine_wochenserie_mit_joker',parameter),
        Promise.resolve().then(()=>rpc.rpc('meine_sammelstatistik',parameter)).catch(()=>({error:true})),
      ]);
      data=serie.data;error=serie.error;
      if(data && !sammlung.error) data={...data,sammlung:sammlung.data};
    }
    catch { error={message:'Nicht verfügbar'}; }
    const aktuell=anmeldung.lesen();
    if(lauf!==version || aktuell?.id!==person.id || aktuell?.pin!==person.pin)return;
    laedt=false;ziel.removeAttribute('aria-busy');
    try {
      if(error)throw new Error('Nicht verfügbar');
      const status=berechneWochenserie(data).wochen.map(w=>w.status);
      const inhalt=JSON.stringify({...data,jetzt:null,status});
      if(bleibt&&gezeigt.inhalt===inhalt)return;
      ziel.classList?.remove('serie-fehler');zeichneWochenserie(ziel,data,{bereich});gezeigt={schluessel,inhalt};
    } catch {
      if(bleibt)return;
      // Einheitlicher Fehlerkasten (stil/einheit.css): ein Satz, eine Aktion.
      const kasten=element(doc,'div','b-fehler');const reihe=element(doc,'div','b-knopfreihe');
      const neu=element(doc,'button','b-knopf-neben serie-neuladen','Erneut versuchen');neu.type='button';neu.dataset.serieNeuladen='';reihe.append(neu);
      kasten.append(element(doc,'p','serie-stand',bereich==='sammlung'?'Deine Sammlung konnte gerade nicht geladen werden.':'Deine Serie konnte gerade nicht geladen werden.'),reihe);ziel.replaceChildren(kasten);ziel.classList?.add('serie-fehler');
    }
  }
  ziel.addEventListener('click',event=>{if(event.target.closest('[data-serie-neuladen]')&&!laedt)void laden();});
  ziel.addEventListener('click',async event=>{
    const knopf=event.target.closest('[data-joker-box]');if(!knopf||laedt)return;
    const person=anmeldung.lesen();if(!person)return;
    laedt=true;knopf.disabled=true;
    try{
      const {data,error}=await rpc.rpc('jokerbox_oeffnen',{p_schiedsrichter_id:person.id,p_pin:person.pin,p_box_id:knopf.dataset.jokerBox});
      if(error)throw error;
      const aktuell=anmeldung.lesen();if(aktuell?.id!==person.id||aktuell?.pin!==person.pin)return;
      await laden(person);
      const text={serienjoker:'Serienjoker',halbhalb:'50/50-Joker','zweiter-versuch':'Zweiter Versuch'}[data.typ];
      const erfolg=element(doc,'p','joker-oeffnung',`Du hast einen Joker erhalten: ${text}.`);erfolg.setAttribute('role','status');
      ziel.querySelector('.joker-vorrat')?.append(erfolg);ziel.querySelector('.joker-motiv')?.focus();
    }catch{
      if(anmeldung.lesen()?.id===person.id){knopf.disabled=false;const fehler=element(doc,'p','joker-oeffnung','Box konnte nicht geöffnet werden. Bitte versuche es erneut; dieselbe Box wird nicht doppelt verbraucht.');fehler.setAttribute('role','status');knopf.parentElement?.append(fehler);}
    }finally{laedt=false;}
  });
  ziel.addEventListener('click',event=>{
    const knopf=event.target.closest('[data-joker-runde]');if(!knopf||laedt)return;
    const person=anmeldung.lesen();if(!person)return;
    const dialog=doc.createElement('dialog');jokerDialog=dialog;dialog.className='serie-joker-dialog';
    const titel=element(doc,'h2','','Joker verbindlich einsetzen?');titel.id='joker-dialog-titel';dialog.setAttribute('aria-labelledby',titel.id);
    const hinweis=element(doc,'p','',`Damit rettest du „${knopf.dataset.jokerTitel}“ für deine private Serie. Der Joker ist danach verbraucht. Quizantworten und Punkte bleiben unverändert.`);
    const fehler=element(doc,'p','');fehler.setAttribute('role','status');
    const zurueck=element(doc,'button','serie-neuladen','Abbrechen');zurueck.type='button';zurueck.autofocus=true;
    const bestaetigen=element(doc,'button','serie-neuladen','Joker einsetzen');bestaetigen.type='button';
    dialog.append(titel,hinweis,fehler,zurueck,bestaetigen);doc.body.append(dialog);
    dialog.addEventListener('close',()=>{dialog.remove();if(jokerDialog===dialog)jokerDialog=null;knopf.focus();});zurueck.onclick=()=>dialog.close();
    bestaetigen.onclick=async()=>{
      const aktuell=anmeldung.lesen();
      if(aktuell?.id!==person.id||aktuell?.pin!==person.pin){dialog.close();return;}
      if(laedt)return;laedt=true;bestaetigen.disabled=true;
      try{
        const {error}=await rpc.rpc('geburtstagsjoker_einloesen',{p_schiedsrichter_id:person.id,p_pin:person.pin,p_runde_id:knopf.dataset.jokerRunde});
        if(error)throw new Error(error.message);
        dialog.close();await laden();ziel.tabIndex=-1;ziel.focus();
      }catch{fehler.textContent='Einlösen nicht möglich. Bitte lade den Serienstand neu; möglicherweise ist die Frist abgelaufen oder der Joker bereits verbraucht.';}
      finally{laedt=false;bestaetigen.disabled=false;}
    };
    dialog.showModal();
  });
  return {laden};
}
