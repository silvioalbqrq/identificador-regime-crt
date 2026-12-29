(function(){
"use strict";
var docs=[], seq=0, page=1, perPage=10;
var dropZone=document.getElementById('dropZone'), fileInput=document.getElementById('fileInput'),
    dirInput=document.getElementById('dirInput'), tbody=document.getElementById('tableBody'),
    searchInput=document.getElementById('searchInput'), regimeFilter=document.getElementById('regimeFilter'),
    perPageSel=document.getElementById('perPage'),
    toastEl=document.getElementById('toast'), toastTimer=null;

function toast(m){toastEl.textContent=m;toastEl.classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(function(){toastEl.classList.remove('show')},3500)}
function gv(p,t){if(!p)return null;var e=p.getElementsByTagName(t)[0];return e?e.textContent.trim():null}
function direct(p,t){if(!p)return null;for(var i=0;i<p.childNodes.length;i++){var n=p.childNodes[i];if(n.nodeType===1&&n.nodeName===t)return n.textContent.trim()}return null}
function num(v){if(v==null||v==='')return NaN;var n=parseFloat(String(v).replace(',','.'));return isNaN(n)?NaN:n}
function fmtPIS(v){if(v==null||isNaN(v))return '—';return v.toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:4})+'%'}
function fmtMoney(v){if(v==null||isNaN(v))return '—';return 'R$ '+Number(v||0).toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2})}
function near(a,b,tol){return Math.abs(a-b)<=tol}

/* Classificação conforme NT 2026.005 v1.00, item 2.1 (CRT + tpRegimeIBSCBS) */
function classify(crt,tp,pPIS){
  crt=(crt==null?'':String(crt).trim());
  tp=(tp==null?'':String(tp).trim());
  var pis='';
  if(pPIS!=null&&!isNaN(pPIS)){
    if(near(pPIS,0.65,0.02))pis=' Indício de Lucro Presumido pelo pPIS '+fmtPIS(pPIS)+' — a NT 2026.005 não define o regime pelo PIS.';
    else if(near(pPIS,1.65,0.02))pis=' Indício de Lucro Real pelo pPIS '+fmtPIS(pPIS)+' — a NT 2026.005 não define o regime pelo PIS.';
  }
  if(crt==='1'||crt==='2'){
    var suf=(crt==='1')?'Simples Nacional':'Simples Nacional — excesso de sublimite';
    var cls=(crt==='1')?'b-1':'b-2';
    if(tp==='1')return{key:crt,nome:suf+' — com Regime Regular do IBS/CBS',classe:cls,tp:tp,rr:true,ibs:'regular',inc:false,
      interp:'CRT '+crt+' + tpRegimeIBSCBS=1 → Simples com opção pelo regime regular do IBS/CBS: informa gIBSUF, gIBSMun e gCBS (NT 2026.005, 2.1 e 2.3).'};
    if(tp==='')return{key:crt,nome:suf+' — regime IBS/CBS não informado',classe:cls,tp:'',rr:null,ibs:'nao_informado',inc:false,
      interp:'CRT '+crt+' sem tpRegimeIBSCBS → não é possível afirmar se houve opção pelo regime regular. Em XML gerado a partir da NT 2026.005 (produção 16/11/2026), a ausência indica Simples sem regime regular, com IBS/CBS no gTribSN; em XML anterior, o campo simplesmente não existia.'};
    return{key:'X',nome:'Inconsistente: CRT '+crt+' com tpRegimeIBSCBS='+tp,classe:'b-x',tp:tp,rr:null,ibs:'?',inc:true,
      interp:'tpRegimeIBSCBS='+tp+' só é admitido para CRT=3 (NT 2026.005, 2.1). Revise o XML do emitente.'};
  }
  if(crt==='3'){
    if(tp==='2')return{key:'3P',nome:'Regime Normal — opção pendente pelo Simples (CRT 1)',classe:'b-3p',tp:tp,rr:false,ibs:'regular',inc:false,
      interp:'CRT 3 + tpRegimeIBSCBS=2 → opção pelo Simples (CRT 1) indeferida e em discussão, sem opção pelo regime regular do IBS/CBS. Considerado regime regular para todos os fins, inclusive crédito e apuração (NT 2026.005, 2.1).'};
    if(tp==='3')return{key:'3P',nome:'Regime Normal — opção pendente pelo Simples (CRT 2)',classe:'b-3p',tp:tp,rr:false,ibs:'regular',inc:false,
      interp:'CRT 3 + tpRegimeIBSCBS=3 → opção pelo Simples com excesso de sublimite (CRT 2) indeferida e em discussão, sem opção pelo regime regular do IBS/CBS. Considerado regime regular para todos os fins (NT 2026.005, 2.1).'};
    if(tp==='4')return{key:'3P',nome:'Regime Normal — opção pendente pelo Simples, com Regime Regular',classe:'b-3p',tp:tp,rr:true,ibs:'regular',inc:false,
      interp:'CRT 3 + tpRegimeIBSCBS=4 → opção pendente pelo Simples (vai migrar para CRT 1 ou 2) e optante do regime regular do IBS/CBS (NT 2026.005, 2.1).'};
    if(tp==='')return{key:'3',nome:'Regime Normal',classe:'b-3',tp:'',rr:false,ibs:'regular',inc:false,
      interp:'CRT 3 sem tpRegimeIBSCBS → Regime Normal (regime regular do IBS/CBS), sem opção pendente pelo Simples. Em XML anterior à NT 2026.005 o campo não existia.'+pis};
    return{key:'X',nome:'Inconsistente: CRT 3 com tpRegimeIBSCBS=1',classe:'b-x',tp:tp,rr:null,ibs:'?',inc:true,
      interp:'tpRegimeIBSCBS=1 é exclusivo de emitente CRT=1 ou 2 (NT 2026.005, 2.1). Revise o XML.'};
  }
  if(crt==='4')return{key:'4',nome:'MEI — Microempreendedor Individual',classe:'b-4',tp:tp,rr:false,ibs:'mei',inc:false,
    interp:'CRT 4 → MEI. Não deve informar o grupo IBSCBS (NT 2026.005, 2.3).'+(tp?' tpRegimeIBSCBS também não é previsto para MEI.':'')};
  return{key:'0',nome:'CRT não encontrado / inválido',classe:'b-0',tp:tp,rr:null,ibs:'?',inc:false,
    interp:'Tag <CRT> ausente ou com valor inesperado ("'+crt+'"). Verifique se é NF-e/NFC-e válida.'};
}

function manualReg(k){
  if(k==='1')return{key:'1',nome:'Simples Nacional',classe:'b-1',tp:'',rr:false,ibs:'simples',inc:false,interp:'Ajuste manual: Simples Nacional.'};
  if(k==='2')return{key:'2',nome:'Simples Nacional — excesso de sublimite',classe:'b-2',tp:'',rr:false,ibs:'simples',inc:false,interp:'Ajuste manual: Simples com excesso de sublimite.'};
  if(k==='3')return{key:'3',nome:'Regime Normal',classe:'b-3',tp:'',rr:false,ibs:'regular',inc:false,interp:'Ajuste manual: Regime Normal.'};
  if(k==='3P')return{key:'3P',nome:'Regime Normal — opção pendente pelo Simples',classe:'b-3p',tp:'',rr:false,ibs:'regular',inc:false,interp:'Ajuste manual: opção pendente pelo Simples Nacional.'};
  if(k==='4')return{key:'4',nome:'MEI — Microempreendedor Individual',classe:'b-4',tp:'',rr:false,ibs:'mei',inc:false,interp:'Ajuste manual: MEI.'};
  return{key:'0',nome:'CRT não encontrado / inválido',classe:'b-0',tp:'',rr:null,ibs:'?',inc:false,interp:'Ajuste manual.'};
}
function applyManual(d,key){
  if(!key){if(d.regAuto)d.reg=d.regAuto;d.manual=null;return}
  if(!d.regAuto)d.regAuto=d.reg;
  var m=manualReg(key);
  m.interp+=' (leitura automática era: '+d.regAuto.nome+')';
  d.reg=m;d.manual=key;
}

function mostFrequent(arr){
  var freq={},best=arr[0],bestN=0;
  arr.forEach(function(v){var k=Number(v).toFixed(4);freq[k]=(freq[k]||0)+1;if(freq[k]>bestN){bestN=freq[k];best=v}});
  return best;
}

function conferir(o){
  var checks=[];
  var tp=(o.tp==null?'':String(o.tp).trim());
  if(o.hasItem&&!o.gTot)checks.push('Regra 1275: itens com gTribSN e total gTribSN ausente');
  if(!o.hasItem&&o.gTot)checks.push('Regra 1276: total gTribSN informado sem gTribSN nos itens');
  if(o.gTot&&!isNaN(o.vIBSSNtot)&&Math.abs(o.vIBSSNtot-o.vIBSSNsum)>0.01)checks.push('Regra 1277: vIBSSN total difere da soma dos itens');
  if(o.gTot&&!isNaN(o.vCBSSNtot)&&Math.abs(o.vCBSSNtot-o.vCBSSNsum)>0.01)checks.push('Regra 1284: vCBSSN total difere da soma dos itens');
  if(o.crt==='4'&&(o.itemIBSCBS||o.hasItem||o.gTot))checks.push('MEI (CRT 4) não deve informar o grupo IBSCBS');
  if(o.camposNT){
    var exigeAtivSN=o.crt==='1'||o.crt==='2'||(o.crt==='3'&&(tp==='2'||tp==='3'||tp==='4'));
    if(exigeAtivSN&&!o.cAtiv.length)checks.push('cAtivSN ausente — a NT 2026.005 (2.2) exige o código de atividade em cada item');
    if((((o.crt==='1'||o.crt==='2')&&tp==='1')||(o.crt==='3'&&tp==='4'))&&(o.hasItem||o.gTot))checks.push('gTribSN não deve ser informado em quem optou pelo regime regular (NT 2026.005, 2.3)');
    if(((o.crt==='3'&&tp==='3')||(o.crt==='2'&&tp===''))&&o.temIBSSN)checks.push('gIBSSN não deve ser informado neste regime — o gTribSN leva só gCBSSN (NT 2026.005, 2.3)');
  }
  return checks;
}

function parseNFe(inf,fileName){
  var emit=inf.getElementsByTagName('emit')[0];
  if(!emit)return{error:'Tag <emit> não encontrada.'};
  var crt=direct(emit,'CRT'); if(crt==null)crt=gv(emit,'CRT');
  var tp=direct(emit,'tpRegimeIBSCBS'); if(tp==null)tp=gv(emit,'tpRegimeIBSCBS'); if(tp==null)tp='';
  var nome=gv(emit,'xNome')||'(emitente sem nome)';
  var cnpj=gv(emit,'CNPJ')||gv(emit,'CPF')||'—';
  var uf=gv(emit,'UF')||'';
  var ide=inf.getElementsByTagName('ide')[0];
  var nNF=ide?gv(ide,'nNF'):null, serie=ide?gv(ide,'serie'):null, mod=ide?gv(ide,'mod'):null;
  var tipo=(mod==='65')?'NFC-e':'NF-e';
  var dets=inf.getElementsByTagName('det');
  var pPIS=null,pisCST=null,pisGrupo='—',pList=[];
  var pCBS=null,cbsCST=null,cbsList=[];
  var cAtiv=[], hasItemTribSN=false, temIBSSN=false, itemIBSCBS=false, vIBSSNsum=0, vCBSSNsum=0;
  for(var d=0;d<dets.length;d++){
    var det=dets[d];
    var prod=det.getElementsByTagName('prod')[0];
    var ca=direct(prod,'cAtivSN'); if(ca==null)ca=gv(det,'cAtivSN');
    if(ca&&cAtiv.indexOf(ca)<0)cAtiv.push(ca);
    if(det.getElementsByTagName('IBSCBS').length)itemIBSCBS=true;
    var gtsn=det.getElementsByTagName('gTribSN')[0];
    if(gtsn){
      hasItemTribSN=true;
      if(gtsn.getElementsByTagName('gIBSSN').length)temIBSSN=true;
      var a=num(gv(gtsn,'vIBSSN')); if(!isNaN(a))vIBSSNsum+=a;
      var b=num(gv(gtsn,'vCBSSN')); if(!isNaN(b))vCBSSNsum+=b;
    }
    var cbs=det.getElementsByTagName('CBS')[0];
    if(cbs){
      var vcbs=num(gv(cbs,'pCBS'));
      if(!isNaN(vcbs))cbsList.push(vcbs);
      if(cbsCST==null){var cc=gv(cbs,'CST');if(cc)cbsCST=cc;}
    }
    var pis=det.getElementsByTagName('PIS')[0];
    if(!pis)continue;
    var v=num(gv(pis,'pPIS'));
    if(!isNaN(v))pList.push(v);
    if(pisCST==null){var c=gv(pis,'CST');if(c)pisCST=c;}
    if(pisGrupo==='—'){
      if(pis.getElementsByTagName('PISAliq').length)pisGrupo='PISAliq (tributado por alíquota)';
      else if(pis.getElementsByTagName('PISQtde').length)pisGrupo='PISQtde';
      else if(pis.getElementsByTagName('PISNT').length)pisGrupo='PISNT (não tributado)';
      else if(pis.getElementsByTagName('PISOutr').length)pisGrupo='PISOutr';
      else if(pis.getElementsByTagName('PISSN').length||pis.getElementsByTagName('PISN').length)pisGrupo='PISSN (Simples)';
    }
  }
  if(pList.length)pPIS=mostFrequent(pList);
  if(cbsList.length)pCBS=mostFrequent(cbsList);

  var tot=inf.getElementsByTagName('total')[0];
  var ibsTot=tot?tot.getElementsByTagName('IBSCBSTot')[0]:null;
  var gTot=ibsTot?ibsTot.getElementsByTagName('gTribSN')[0]:null;
  var vIBSSNtot=gTot?num(gv(gTot,'vIBSSN')):NaN;
  var vCBSSNtot=gTot?num(gv(gTot,'vCBSSN')):NaN;

  var vNF=num(gv(inf,'vNF'));
  if(isNaN(vNF)){
    var icms=tot?tot.getElementsByTagName('ICMSTot')[0]:null;
    vNF=icms?num(gv(icms,'vNF')):NaN;
  }
  if(isNaN(vNF)){
    var soma=0,achou=false;
    for(var s=0;s<dets.length;s++){var pr=dets[s].getElementsByTagName('prod')[0];if(pr){var vp=num(gv(pr,'vProd'));if(!isNaN(vp)){soma+=vp;achou=true}}}
    vNF=achou?soma:0;
  }

  var temCamposNT=(tp!=null&&tp!=='')||cAtiv.length>0||hasItemTribSN||!!gTot||itemIBSCBS;
  var checks=conferir({crt:crt,tp:tp,cAtiv:cAtiv,camposNT:temCamposNT,hasItem:hasItemTribSN,temIBSSN:temIBSSN,
    itemIBSCBS:itemIBSCBS,gTot:!!gTot,vIBSSNtot:vIBSSNtot,vIBSSNsum:vIBSSNsum,vCBSSNtot:vCBSSNtot,vCBSSNsum:vCBSSNsum});

  var cls=classify(crt,tp,pPIS);
  return{id:++seq,chave:inf.getAttribute('Id')||'',tipo:tipo,fileName:fileName,nome:nome,cnpj:cnpj,uf:uf,nNF:nNF||'?',serie:serie||'?',mod:mod||'',
    crt:crt,tp:tp,cAtiv:cAtiv,pPIS:pPIS,pisCST:pisCST,pisGrupo:pisGrupo,pCBS:pCBS,cbsCST:cbsCST,reg:cls,camposNT:temCamposNT,
    hasItemTribSN:hasItemTribSN,hasTotTribSN:!!gTot,itemIBSCBS:itemIBSCBS,
    vIBSSNsum:vIBSSNsum,vCBSSNsum:vCBSSNsum,vIBSSNtot:vIBSSNtot,vCBSSNtot:vCBSSNtot,
    checks:checks,nItens:dets.length,vNF:vNF||0,origem:'<CRT> + <tpRegimeIBSCBS> em <emit>'};
}

function parseXML(text,fileName){
  var p=new DOMParser(), xml=p.parseFromString(text,'text/xml');
  if(xml.getElementsByTagName('parsererror').length>0)return{error:'XML inválido.'};
  var infs=xml.getElementsByTagName('infNFe');
  if(!infs.length){ /* XML com namespace prefixado (ex.: <nfe:infNFe>): remove os prefixos e tenta de novo */
    var limpo=text.replace(/\s+xmlns:[A-Za-z_][\w.-]*="[^"]*"/g,'').replace(/<(\/?)[A-Za-z_][\w.-]*:/g,'<$1');
    var xml2=p.parseFromString(limpo,'text/xml');
    if(!xml2.getElementsByTagName('parsererror').length&&(infs=xml2.getElementsByTagName('infNFe')).length)xml=xml2;
    else return{error:'Arquivo rejeitado: somente NF-e/NFC-e são aceitas (tag <infNFe> não encontrada).'};
  }
  var list=[];
  for(var i=0;i<infs.length;i++){
    var r=parseNFe(infs[i],fileName||'xml');
    if(r.error)return r;
    list.push(r);
  }
  return{list:list};
}

function readFile(f){return new Promise(function(res,rej){var r=new FileReader();r.onload=function(){res(r.result)};r.onerror=function(){rej(r.error)};r.readAsText(f)})}
async function lerArquivo(f){
  try{
    var t=await readFile(f), r=parseXML(t,f.name);
    if(r.error){toast('"'+f.name+'": '+r.error);return{add:0,dup:0,error:true}}
    var add=0,dup=0;
    r.list.forEach(function(d){
      if(d.chave&&docs.some(function(x){return x.chave===d.chave})){dup++;return}
      docs.push(d);add++;
    });
    return{add:add,dup:dup};
  }catch(e){toast('Erro em "'+f.name+'": '+e.message);return{add:0,dup:0,error:true}}
}
async function handleFiles(fs){
  fs=[].slice.call(fs); /* o input é limpo logo após o change: copiar antes de qualquer await */
  var add=0,dup=0,ign=0,rej=0;
  for(var i=0;i<fs.length;i++){
    if(!/\.xml$/i.test(fs[i].name)){ign++;continue}
    var r=await lerArquivo(fs[i]);add+=r.add;dup+=r.dup;if(r.error)rej++;
  }
  if(add||dup){page=1;render()}
  if(add||dup||ign||rej)toast(add+' nota(s) carregada(s)'+(dup?' • '+dup+' repetida(s) ignorada(s)':'')+(ign?' • '+ign+' arquivo(s) não XML ignorado(s)':'')+(rej?' • '+rej+' rejeitado(s)':''));
}

dropZone.addEventListener('click',function(){fileInput.click()});
fileInput.addEventListener('change',function(){handleFiles(fileInput.files);fileInput.value=''});
dirInput.addEventListener('change',function(){handleFiles(dirInput.files);dirInput.value=''});

/* Pasta: usa o seletor de diretório nativo, que já entrega a pasta inteira; sem ele, cai no input webkitdirectory. */
async function lerPasta(handle){
  var fs=[];
  async function varrer(dir){
    for await(var e of dir.values()){
      if(e.kind==='file')fs.push(await e.getFile());
      else if(e.kind==='directory')await varrer(e);
    }
  }
  await varrer(handle);
  return fs;
}
function escolherPasta(){
  if(!window.showDirectoryPicker){dirInput.click();return}
  window.showDirectoryPicker().then(lerPasta).then(function(fs){if(fs.length)handleFiles(fs)}).catch(function(e){
    if(!e||e.name!=='AbortError')dirInput.click();
  });
}
document.getElementById('btnFolder').addEventListener('click',function(ev){ev.stopPropagation();escolherPasta()});
['dragover','dragenter'].forEach(function(e){dropZone.addEventListener(e,function(ev){ev.preventDefault();dropZone.classList.add('dragover')})});
['dragleave','drop'].forEach(function(e){dropZone.addEventListener(e,function(ev){ev.preventDefault();dropZone.classList.remove('dragover')})});
dropZone.addEventListener('drop',function(e){if(e.dataTransfer.files.length)handleFiles(e.dataTransfer.files)});

function isIncons(d){return d.reg.key==='X'||d.reg.key==='0'}
function filtered(){
  var q=searchInput.value.trim().toUpperCase(), f=regimeFilter.value;
  return docs.filter(function(d){
    if(f!=='all'){
      if(f==='3'){if(!(d.reg.key==='3'||d.reg.key==='3P'))return false}
      else if(f==='REG'){if(d.reg.ibs!=='regular')return false}
      else if(f==='RR'){if(d.reg.rr!==true)return false}
      else if(f==='CHK'){if(!d.checks.length)return false}
      else if(f==='X'){if(!isIncons(d))return false}
      else if(d.reg.key!==f)return false;
    }
    if(q){var h=(d.nome+' '+d.cnpj+' '+d.fileName+' '+(d.nNF||'')).toUpperCase();
      if(h.indexOf(q)<0){var qd=q.replace(/\D/g,'');if(!qd||String(d.cnpj).replace(/\D/g,'').indexOf(qd)<0)return false}}
    return true;
  });
}
function sum(arr){var s=0;for(var i=0;i<arr.length;i++)s+=arr[i].vNF||0;return s}

function render(){
  function by(k){return docs.filter(function(d){return d.reg.key===k})}
  var L1=by('1'),L2=by('2'),L3=docs.filter(function(d){return d.reg.key==='3'||d.reg.key==='3P'}),
      LP=by('3P'),L4=by('4'),L0=by('0'),LX=by('X'),
      s1=sum(L1),s2=sum(L2),s3=sum(L3),sP=sum(LP),s4=sum(L4),sT=sum(docs),sX=sum(L0)+sum(LX);
  document.getElementById('v1').textContent=fmtMoney(s1);
  document.getElementById('v2').textContent=fmtMoney(s2);
  document.getElementById('v3').textContent=fmtMoney(s3);
  document.getElementById('vP').textContent=fmtMoney(sP);
  document.getElementById('v4').textContent=fmtMoney(s4);
  document.getElementById('vX').textContent=fmtMoney(sX);
  document.getElementById('vTotal').textContent=fmtMoney(sT);
  var rr1=L1.filter(function(d){return d.reg.rr}).length, rr2=L2.filter(function(d){return d.reg.rr}).length;
  document.getElementById('c1').textContent=L1.length+' nota(s)'+(L1.length?' • '+rr1+' c/ reg. regular':'');
  document.getElementById('c2').textContent=L2.length+' nota(s)'+(L2.length?' • '+rr2+' c/ reg. regular':'');
  document.getElementById('c3').textContent=L3.length+' nota(s)'+(LP.length?' • '+LP.length+' c/ opção pendente':'');
  document.getElementById('cP').textContent=LP.length+' nota(s)';
  document.getElementById('c4').textContent=L4.length+' nota(s)';
  var chk=docs.filter(function(d){return d.checks.length}).length;
  document.getElementById('cX').textContent=(L0.length+LX.length)+' nota(s)';
  var leg=docs.filter(function(d){return !d.camposNT&&d.crt!=='4'}).length;
  document.getElementById('cTotal').textContent=docs.length+' nota(s)'+(leg?' • '+leg+' sem campos da NT':'')+(chk?' • '+chk+' c/ alerta':'');
  document.getElementById('hdrTotal').textContent=docs.length;
  document.getElementById('hdrValor').textContent=fmtMoney(sT);
  document.getElementById('hdrRegime').textContent=docs.length===0?'—':(L1.length+L2.length)+' Simples • '+L3.length+' Normal • '+L4.length+' MEI'+((L0.length+LX.length)?' • '+(L0.length+LX.length)+' inconsist.':'');
  var fLen=filtered().length, totalPages=Math.max(1,Math.ceil(fLen/perPage));
  if(page>totalPages)page=totalPages;
  if(page<1)page=1;
  document.getElementById('itemCountTag').textContent='('+fLen+' de '+docs.length+') • Pág. '+page+'/'+totalPages;
  var clearBar=document.getElementById('clearBar');
  if(docs.length){clearBar.style.display='';document.getElementById('clearCount').textContent=docs.length+' nota(s) carregada(s) — limpe para carregar outros XMLs.'}
  else{clearBar.style.display='none'}
  document.getElementById('printDate').textContent='Gerado em '+new Date().toLocaleString('pt-BR')+' • Total geral '+fmtMoney(sT)+' em '+docs.length+' nota(s) • NT 2026.005 v1.00';
  renderTable();
}

function renderTable(){
  var list=filtered();tbody.textContent='';
  var foot=document.getElementById('tableFoot');
  var pgInfo=document.getElementById('pgInfo'),pgPage=document.getElementById('pgPage');
  function updPag(total,totalPages){
    pgInfo.textContent=list.length+' resultado(s) • '+total+' na página atual';
    pgPage.textContent='Pág. '+page+'/'+totalPages;
    document.getElementById('pgFirst').disabled=document.getElementById('pgPrev').disabled=(page<=1);
    document.getElementById('pgNext').disabled=document.getElementById('pgLast').disabled=(page>=totalPages);
  }
  if(!docs.length){tbody.innerHTML='<tr><td colspan="12" class="empty-state">Nenhum arquivo XML carregado ainda.</td></tr>';foot.style.display='none';updPag(0,1);return}
  if(!list.length){tbody.innerHTML='<tr><td colspan="12" class="empty-state">Nenhum resultado para o filtro atual.</td></tr>';foot.style.display='none';updPag(0,1);return}
  var totalPages=Math.max(1,Math.ceil(list.length/perPage));
  if(page>totalPages)page=totalPages;
  var start=(page-1)*perPage, pageItems=list.slice(start,start+perPage);
  pageItems.forEach(function(d,i){
    var idx=start+i;
    var tr=document.createElement('tr');
    function td(txt,cls){var e=document.createElement('td');if(cls)e.className=cls;if(txt!=null)e.textContent=txt;return e}
    var thn=document.createElement('th');thn.setAttribute('scope','row');thn.className='text-center';thn.textContent=idx+1;tr.appendChild(thn);
    var te=document.createElement('td');
    var n1=document.createElement('div');n1.className='emit-name';n1.textContent=d.nome;te.appendChild(n1);
    var n2=document.createElement('div');n2.className='emit-sub';n2.textContent='CNPJ/CPF: '+d.cnpj+(d.uf?' • UF: '+d.uf:'');te.appendChild(n2);
    tr.appendChild(te);
    var tf=document.createElement('td');
    var f1=document.createElement('div');f1.className='emit-sub';f1.style.color='#0f172a';f1.style.fontWeight='600';f1.textContent=d.fileName;f1.title=d.fileName;tf.appendChild(f1);
    var f2=document.createElement('div');f2.className='emit-sub';f2.textContent='NF '+(d.nNF||'?')+' • Série '+(d.serie||'?')+(d.mod?' • Mod. '+d.mod:'')+' • '+d.tipo+' • '+d.nItens+' item(ns)';tf.appendChild(f2);
    tr.appendChild(tf);
    var tc=document.createElement('td');tc.className='text-center col-crt';
    var chip=document.createElement('span');chip.className='crt-chip';chip.textContent='CRT '+(d.crt==null?'?':d.crt);chip.title=(d.origem||'<CRT>')+' • PIS: '+((d.pPIS==null||isNaN(d.pPIS))?'ausente':fmtPIS(d.pPIS));tc.appendChild(chip);tr.appendChild(tc);

    var ttp=document.createElement('td');ttp.className='text-center';
    var chipt=document.createElement('span');chipt.className='tp-chip';chipt.textContent=d.tp?('tp '+d.tp):'—';
    chipt.title='emit/tpRegimeIBSCBS: '+(d.tp?'informado':'não informado');
    ttp.appendChild(chipt);tr.appendChild(ttp);

    var trg=document.createElement('td');trg.className='text-center';
    var bd=document.createElement('span');bd.className='badge '+d.reg.classe+' badge-reg';bd.textContent=d.reg.nome;bd.title=d.reg.interp;trg.appendChild(bd);tr.appendChild(trg);

    var tca=document.createElement('td');tca.className='text-center';
    if(d.cAtiv.length){d.cAtiv.forEach(function(c){var s=document.createElement('span');s.className='cativ-chip';s.textContent=c;tca.appendChild(s)})}
    else{tca.textContent='—'}
    tr.appendChild(tca);

    var tib=document.createElement('td');tib.className='text-center';
    if(d.hasItemTribSN||d.hasTotTribSN){
      var vi=!isNaN(d.vIBSSNtot)?d.vIBSSNtot:d.vIBSSNsum;
      var vc=!isNaN(d.vCBSSNtot)?d.vCBSSNtot:d.vCBSSNsum;
      var li1=document.createElement('div');li1.className='emit-sub';li1.style.color='#1d4ed8';li1.style.fontWeight='700';li1.textContent='IBS '+fmtMoney(vi);tib.appendChild(li1);
      var li2=document.createElement('div');li2.className='emit-sub';li2.style.color='#4338ca';li2.style.fontWeight='700';li2.textContent='CBS '+fmtMoney(vc);tib.appendChild(li2);
      var li3=document.createElement('div');li3.className='emit-sub';li3.textContent=d.hasTotTribSN?'total gTribSN':'só itens';
      tib.appendChild(li3);
    }else{tib.textContent='—'}
    tr.appendChild(tib);

    var tp=document.createElement('td');tp.className='text-center';
    var temPIS=!(d.pPIS==null||isNaN(d.pPIS)), temCBS=!(d.pCBS==null||isNaN(d.pCBS));
    if(temPIS){
      var pc=document.createElement('span');pc.className='pis-chip';pc.textContent='pPIS '+fmtPIS(d.pPIS);
      pc.title='PIS — grupo: '+d.pisGrupo+(d.pisCST?' • CST PIS: '+d.pisCST:'');tp.appendChild(pc);
      if(d.pisCST){var cs=document.createElement('div');cs.className='emit-sub';cs.textContent='CST '+d.pisCST;tp.appendChild(cs)}
    }else if(temCBS){
      var cb=document.createElement('span');cb.className='pis-chip';cb.textContent='CBS '+fmtPIS(d.pCBS);
      cb.title='CBS (pCBS) — cobrança de CBS/IBS a partir de 01/03/2027'+(d.cbsCST?' • CST CBS: '+d.cbsCST:'');tp.appendChild(cb);
      if(d.cbsCST){var cv=document.createElement('div');cv.className='emit-sub';cv.textContent='CST '+d.cbsCST;tp.appendChild(cv)}
    }else{tp.textContent='—'}
    if(temPIS&&temCBS){var mx=document.createElement('div');mx.className='emit-sub';mx.textContent='CBS '+fmtPIS(d.pCBS);tp.appendChild(mx)}
    tr.appendChild(tp);

    var tv=document.createElement('td');tv.className='text-right';
    var vv=document.createElement('div');vv.className='val-nf';vv.textContent=fmtMoney(d.vNF);tv.appendChild(vv);
    var vs=document.createElement('div');vs.className='val-nf-sub';vs.textContent='vNF • NF '+(d.nNF||'?');tv.appendChild(vs);
    tr.appendChild(tv);

    var ti=document.createElement('td');ti.style.color='#475569';ti.textContent=d.reg.interp;
    if(d.checks.length){var ck=document.createElement('div');ck.className='chk';ck.textContent='⚠ '+d.checks.join(' • ');ti.appendChild(ck)}
    else if(d.camposNT){var ok=document.createElement('div');ok.className='chk chk-ok';ok.textContent='✓ Conferência NT 2026.005 sem divergências';ti.appendChild(ok)}
    if(!d.camposNT&&d.crt!=='4'){var lg=document.createElement('div');lg.className='chk chk-neutro';lg.textContent='XML sem os campos da NT 2026.005 (tpRegimeIBSCBS, cAtivSN, gTribSN) — emitido antes da implantação';ti.appendChild(lg)}
    tr.appendChild(ti);

    var ta=document.createElement('td');ta.className='text-center';
    var fix=document.createElement('select');fix.className='fix-select';fix.setAttribute('aria-label','Corrigir regime de '+(d.nome||'emitente'));fix.title='Corrigir regime quando o XML não traz marcador suficiente';
    var opts=[['','Corrigir…'],['1','CRT 1 • Simples'],['2','CRT 2 • Sublimite'],['3','Normal'],['3P','Normal • opção pendente'],['4','CRT 4 • MEI']];
    for(var oi=0;oi<opts.length;oi++){var oo=document.createElement('option');oo.value=opts[oi][0];oo.textContent=opts[oi][1];fix.appendChild(oo)}
    fix.value=d.manual||'';
    fix.addEventListener('change',function(){applyManual(d,fix.value);render()});
    if(d.manual){fix.style.borderColor='#f59e0b';fix.style.background='#fffbeb'}
    ta.appendChild(fix);
    var del=document.createElement('button');del.className='btn-action';del.style.marginTop='6px';del.innerHTML='<svg class="icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M6 6l12 12M18 6 6 18"/></svg>';
    del.title='Remover';del.setAttribute('aria-label','Remover '+(d.fileName||'nota'));del.addEventListener('click',function(){docs=docs.filter(function(x){return x.id!==d.id});render()});
    ta.appendChild(del);tr.appendChild(ta);
    tbody.appendChild(tr);
  });

  function sl(k){return sum(list.filter(function(d){return d.reg.key===k}))}
  var parts=[],g1=sl('1'),g2=sl('2'),g3=sl('3'),gP=sl('3P'),g4=sl('4'),g0=sl('0')+sl('X'),gT=sum(list);
  if(list.filter(function(d){return d.reg.key==='1'}).length)parts.push('Simples '+fmtMoney(g1));
  if(list.filter(function(d){return d.reg.key==='2'}).length)parts.push('Sublimite '+fmtMoney(g2));
  if(list.filter(function(d){return d.reg.key==='3'}).length)parts.push('Normal '+fmtMoney(g3));
  if(list.filter(function(d){return d.reg.key==='3P'}).length)parts.push('Opção pendente '+fmtMoney(gP));
  if(list.filter(function(d){return d.reg.key==='4'}).length)parts.push('MEI '+fmtMoney(g4));
  if(list.filter(isIncons).length)parts.push('Inconsist./s/CRT '+fmtMoney(g0));
  document.getElementById('footDetail').textContent=parts.join(' • ')||'—';
  document.getElementById('footTotal').textContent='TOTAL '+fmtMoney(gT)+' ('+list.length+' NFs)';
  foot.style.display='';
  updPag(pageItems.length,totalPages);
}

searchInput.addEventListener('input',function(){page=1;render()});
regimeFilter.addEventListener('change',function(){page=1;render()});
perPageSel.addEventListener('change',function(){perPage=parseInt(perPageSel.value,10)||10;page=1;render()});
document.getElementById('pgFirst').addEventListener('click',function(){page=1;render()});
document.getElementById('pgPrev').addEventListener('click',function(){if(page>1){page--;render()}});
document.getElementById('pgNext').addEventListener('click',function(){page++;render()});
document.getElementById('pgLast').addEventListener('click',function(){var tp=Math.max(1,Math.ceil(filtered().length/perPage));page=tp;render()});
var _savePage=1,_savePer=10;
window.addEventListener('beforeprint',function(){_savePage=page;_savePer=perPage;page=1;perPage=Math.max(filtered().length,1);renderTable();var fl=document.getElementById('footLabel');if(fl)fl.colSpan=9});
window.addEventListener('afterprint',function(){page=_savePage;perPage=_savePer;var fl=document.getElementById('footLabel');if(fl)fl.colSpan=9;renderTable()});
function clearAll(){if(!docs.length)return;if(confirm('Remover todos os XMLs e carregar outros?')){docs=[];page=1;render()}}
document.getElementById('btnClear').addEventListener('click',clearAll);
document.getElementById('btnClearTop').addEventListener('click',clearAll);
document.getElementById('btnPrint').addEventListener('click',function(){window.print()});
document.getElementById('btnCSV').addEventListener('click',function(){
  if(!docs.length){toast('Nada para exportar.');return}
  var head=['arquivo','emitente','cnpj_cpf','uf','nNF','serie','mod','tipo','crt','tp_regime_ibscbs','regime','regime_regular_ibscbs','regime_ibs_cbs','c_ativ_sn','gTRIBsn_itens','vIBSSN','vCBSSN','vIBSSN_total','vCBSSN_total','conferencia','cst_pis','grupo_pis','pPIS_percent','pCBS_percent','valor_nf','interpretacao'];
  var q=function(v){return '"'+String(v==null?'':v).replace(/"/g,'""')+'"'};
  var lines=[head.join(';')];
  filtered().forEach(function(d){
    var vi=!isNaN(d.vIBSSNtot)?d.vIBSSNtot:d.vIBSSNsum;
    var vc=!isNaN(d.vCBSSNtot)?d.vCBSSNtot:d.vCBSSNsum;
    lines.push([d.fileName,d.nome,d.cnpj,d.uf,d.nNF,d.serie,d.mod,d.tipo,d.crt==null?'':d.crt,d.tp,
      d.reg.nome,d.reg.rr===true?'sim':(d.reg.rr===false?'não':''),
      d.reg.ibs==='?'?'':(d.reg.ibs||''),d.cAtiv.join(' '),
      d.hasItemTribSN?'sim':'não',(d.hasItemTribSN||d.hasTotTribSN)?String(vi.toFixed(2)).replace('.',','):'',(d.hasItemTribSN||d.hasTotTribSN)?String(vc.toFixed(2)).replace('.',','):'',
      isNaN(d.vIBSSNtot)?'':String(d.vIBSSNtot.toFixed(2)).replace('.',','),
      isNaN(d.vCBSSNtot)?'':String(d.vCBSSNtot.toFixed(2)).replace('.',','),
      d.checks.join(' | '),d.pisCST||'',d.pisGrupo,
      (d.pPIS==null||isNaN(d.pPIS))?'':String(d.pPIS).replace('.',','),
      (d.pCBS==null||isNaN(d.pCBS))?'':String(d.pCBS).replace('.',','),
      (d.vNF||0).toFixed(2).replace('.',','),d.reg.interp].map(q).join(';'));
  });
  var blob=new Blob(["\ufeff"+lines.join('\r\n')],{type:'text/csv;charset=utf-8'});
  var a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='regime-crt.csv';a.click();setTimeout(function(){URL.revokeObjectURL(a.href)},2000);
});


/* Service worker ocioso (pos-load): offline e extra, nao compete com a abertura. */
if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
    const registrarSW = () => {
        if ('requestIdleCallback' in window) {
            window.requestIdleCallback(() => navigator.serviceWorker.register('sw.js').catch(() => {}), { timeout: 4000 });
        } else {
            setTimeout(() => navigator.serviceWorker.register('sw.js').catch(() => {}), 1500);
        }
    };
    if (document.readyState === 'complete') registrarSW();
    else window.addEventListener('load', registrarSW, { once: true });
}

/* Gancho de teste/inspeção (não usado pela interface) */
window.__IDENTIFICACRT__={classify:classify,conferir:conferir,parseXML:parseXML,versao:'NT 2026.005 v1.00'};

render();

window.addEventListener('beforeprint',function(){var d=document.querySelector('#como-funciona details');if(d)d.open=true});
})();
