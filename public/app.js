const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const API = '/api';
let notebooks = [], currentBook = null, currentNote = null, activeTool = 'pen', inkColor = '#25263a', lineWidth = 2.5, strokes = [], redoStack = [], drawing = false, currentStroke = null, selectedCover = '#e8e4ff', saveTimer, selectedTextFont = 'Kalam';
const fontStacks = {Kalam:'Kalam, Noteworthy, \"Bradley Hand\", cursive',Caveat:'Caveat, Noteworthy, cursive','Patrick Hand':'\"Patrick Hand\", Noteworthy, cursive',Noteworthy:'Noteworthy, \"Bradley Hand\", cursive',system:'-apple-system, BlinkMacSystemFont, \"Segoe UI\", sans-serif',Georgia:'Georgia, serif',Arial:'Arial, sans-serif','Comic Sans MS':'\"Comic Sans MS\", cursive'};
const canvas = $('#inkCanvas'), ctx = canvas.getContext('2d');
const shapeDefs = [{id:'line',label:'Line',glyph:'／'},{id:'arrow',label:'Arrow',glyph:'➜'},{id:'rect',label:'Rectangle',glyph:'□'},{id:'circle',label:'Circle',glyph:'○'},{id:'triangle',label:'Triangle',glyph:'△'},{id:'diamond',label:'Diamond',glyph:'◇'},{id:'star',label:'Star',glyph:'☆'},{id:'check',label:'Check',glyph:'✓'},{id:'table',label:'Table',glyph:'▦'},{id:'bracket',label:'Bracket',glyph:'⌜'}];
$('#shapeGrid').innerHTML = shapeDefs.map(s=>`<button class="shape-choice" data-shape="${s.id}" title="${s.label}">${s.glyph}</button>`).join('');
function toast(msg){const t=$('#toast');t.textContent=msg;t.classList.add('show');setTimeout(()=>t.classList.remove('show'),2300)}
async function api(url,options={}){const r=await fetch(API+url,{headers:{'Content-Type':'application/json'},...options});if(!r.ok){const e=await r.json().catch(()=>({}));throw new Error(e.error||'Something went wrong');}return r.json()}
function show(view){['welcomeView','libraryView','editorView'].forEach(id=>$('#'+id).classList.toggle('hidden',id!==view))}
function renderNav(){const nav=$('#notebookList');nav.innerHTML=notebooks.map(b=>`<button class="nav-book ${currentBook?.id===b.id?'selected':''}" data-book="${b.id}"><span class="nav-dot" style="--book-color:${b.color}"></span><span>${escapeHtml(b.title)}</span></button>`).join('');$$('[data-book]').forEach(el=>el.onclick=()=>openNotebook(el.dataset.book));}
function renderLibrary(){const grid=$('#notebookGrid');grid.innerHTML=notebooks.map(b=>`<button class="book-card" data-openbook="${b.id}"><div class="book-cover" style="--cover:${b.color}"><div class="cover-lines"></div><div class="cover-icon">✧</div></div><div class="book-name">${escapeHtml(b.title)}</div><div class="book-meta">${escapeHtml(b.subject||'Personal notes')} · ${b.note_count||0} notes</div></button>`).join('') || '<p class="muted">No notebooks yet. Create one to begin.</p>';$$('[data-openbook]').forEach(el=>el.onclick=()=>openNotebook(el.dataset.openbook));}
function escapeHtml(s=''){return String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
async function load(){try{notebooks=await api('/notebooks');$('#connectionLabel').textContent='Database connected · changes save automatically';if(notebooks.length){renderNav();renderLibrary();$('#breadcrumb').innerHTML='My notebooks';show('libraryView')}else show('welcomeView')}catch(e){$('#connectionLabel').textContent='Backend unavailable · start the server';toast(e.message)}}
function openModal(id){$('#'+id).classList.remove('hidden')}function closeModals(){$$('.modal-backdrop').forEach(m=>m.classList.add('hidden'))}
$('#newNotebook').onclick=$('#welcomeCreate').onclick=$('#libraryCreate').onclick=()=>{ $('#newBookTitle').value='';$('#newBookSubject').value='';openModal('notebookModal')};
$$('[data-close]').forEach(b=>b.onclick=closeModals);$$('.modal-backdrop').forEach(m=>m.addEventListener('click',e=>{if(e.target===m)closeModals()}));
$$('.cover').forEach(b=>b.onclick=()=>{$$('.cover').forEach(x=>x.classList.remove('selected'));b.classList.add('selected');selectedCover=b.dataset.color});
$('#createNotebookConfirm').onclick=async()=>{try{const title=$('#newBookTitle').value.trim();if(!title)return toast('Give your notebook a name first.');const book=await api('/notebooks',{method:'POST',body:JSON.stringify({title,subject:$('#newBookSubject').value,color:selectedCover})});notebooks.unshift({...book,note_count:0});closeModals();renderNav();renderLibrary();openNotebook(book.id)}catch(e){toast(e.message)}};
async function openNotebook(id){currentBook=notebooks.find(b=>b.id===id);if(!currentBook)return;renderNav();$('#breadcrumb').innerHTML=`My notebooks <span>/</span> ${escapeHtml(currentBook.title)}`;$('#libraryTitle').textContent=currentBook.title;$('#editorSubject').textContent=(currentBook.subject||currentBook.title).toUpperCase();try{const notes=await api(`/notebooks/${id}/notes`);if(notes.length){await openNote(notes[0].id)}else{const n=await api('/notes',{method:'POST',body:JSON.stringify({notebook_id:id,title:'Untitled note'})});await openNote(n.id)}}catch(e){toast(e.message)}}
async function openNote(id){const n=await api('/notes/'+id);currentNote=n;$('#noteTitle').value=n.title;const saved=document.createElement('div');saved.innerHTML=n.content||'';const wrapper=saved.firstElementChild;if(wrapper?.dataset?.noteflowFont){selectedTextFont=fontStacks[wrapper.dataset.noteflowFont]?wrapper.dataset.noteflowFont:'Kalam';$('#typedLayer').innerHTML=wrapper.innerHTML}else{selectedTextFont='Kalam';$('#typedLayer').innerHTML=n.content||''}$('#editorFontPicker').value=selectedTextFont;$('#typedLayer').style.fontFamily=fontStacks[selectedTextFont];try{strokes=JSON.parse(n.strokes||'[]')}catch{strokes=[]}redoStack=[];show('editorView');resizeCanvas();drawAll();$('#breadcrumb').innerHTML=`My notebooks <span>/</span> ${escapeHtml(currentBook.title)} <span>/</span> Note`;}
function newNote(){if(!currentBook)return;api('/notes',{method:'POST',body:JSON.stringify({notebook_id:currentBook.id,title:'Untitled note'})}).then(n=>openNote(n.id))}
function resizeCanvas(){const rect=canvas.getBoundingClientRect();const ratio=window.devicePixelRatio||1;const old=canvas.width?canvas.toDataURL():null;canvas.width=Math.max(1,Math.floor(rect.width*ratio));canvas.height=Math.max(1,Math.floor(rect.height*ratio));ctx.setTransform(ratio,0,0,ratio,0,0);drawAll();}
function drawStroke(s){if(!s.points?.length)return;ctx.save();ctx.strokeStyle=s.color||'#25263a';ctx.fillStyle=s.color||'#25263a';const avgPressure=s.pointerType==='pen'?s.points.reduce((a,p)=>a+(p.pressure||.5),0)/s.points.length:.55;ctx.lineWidth=(s.width||2.5)*(s.pointerType==='pen'?.75+avgPressure*.65:1);ctx.lineCap='round';ctx.lineJoin='round';if(s.tool==='highlighter'){ctx.globalAlpha=.28;ctx.lineWidth=(s.width||10)*3}ctx.beginPath();ctx.moveTo(s.points[0].x,s.points[0].y);if(s.points.length===1){ctx.lineTo(s.points[0].x+.1,s.points[0].y+.1)}else{for(let i=1;i<s.points.length-1;i++){const p=s.points[i],next=s.points[i+1],mx=(p.x+next.x)/2,my=(p.y+next.y)/2;ctx.quadraticCurveTo(p.x,p.y,mx,my)}const last=s.points[s.points.length-1];ctx.lineTo(last.x,last.y)}ctx.stroke();ctx.restore()}
function drawShape(s){const p=s.points||[];if(!p.length)return;const a=p[0],b=p[p.length-1],x=Math.min(a.x,b.x),y=Math.min(a.y,b.y),w=Math.abs(b.x-a.x),h=Math.abs(b.y-a.y);ctx.save();ctx.strokeStyle=s.color;ctx.lineWidth=s.width||2.5;ctx.lineCap='round';ctx.lineJoin='round';ctx.beginPath();switch(s.shape){case'line':ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);break;case'arrow':ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.moveTo(b.x,b.y);ctx.lineTo(b.x-12*Math.cos(Math.atan2(b.y-a.y,b.x-a.x)-.45),b.y-12*Math.sin(Math.atan2(b.y-a.y,b.x-a.x)-.45));ctx.moveTo(b.x,b.y);ctx.lineTo(b.x-12*Math.cos(Math.atan2(b.y-a.y,b.x-a.x)+.45),b.y-12*Math.sin(Math.atan2(b.y-a.y,b.x-a.x)+.45));break;case'rect':ctx.rect(x,y,w,h);break;case'circle':ctx.ellipse(x+w/2,y+h/2,Math.max(1,w/2),Math.max(1,h/2),0,0,Math.PI*2);break;case'triangle':ctx.moveTo(x+w/2,y);ctx.lineTo(x+w,y+h);ctx.lineTo(x,y+h);ctx.closePath();break;case'diamond':ctx.moveTo(x+w/2,y);ctx.lineTo(x+w,y+h/2);ctx.lineTo(x+w/2,y+h);ctx.lineTo(x,y+h/2);ctx.closePath();break;case'star':{const cx=x+w/2,cy=y+h/2,r=Math.min(w,h)/2;for(let i=0;i<10;i++){const rr=i%2?r*.42:r;const ang=-Math.PI/2+i*Math.PI/5;const xx=cx+Math.cos(ang)*rr,yy=cy+Math.sin(ang)*rr;i?ctx.lineTo(xx,yy):ctx.moveTo(xx,yy)}ctx.closePath();break}case'check':ctx.moveTo(x,y+h*.5);ctx.lineTo(x+w*.35,y+h);ctx.lineTo(x+w,y);break;case'table':{const cols=3,rows=3;ctx.rect(x,y,w,h);for(let i=1;i<cols;i++){ctx.moveTo(x+w*i/cols,y);ctx.lineTo(x+w*i/cols,y+h)}for(let i=1;i<rows;i++){ctx.moveTo(x,y+h*i/rows);ctx.lineTo(x+w,y+h*i/rows)}break}case'bracket':ctx.moveTo(x+w,y);ctx.lineTo(x,y);ctx.lineTo(x,y+h);ctx.lineTo(x+w,y+h);break;}ctx.stroke();ctx.restore()}
function drawAll(){const r=canvas.getBoundingClientRect();ctx.clearRect(0,0,r.width,r.height);strokes.forEach(s=>s.kind==='shape'?drawShape(s):drawStroke(s))}
function point(e){const r=canvas.getBoundingClientRect();return{x:e.clientX-r.left,y:e.clientY-r.top,pressure:e.pressure||.5}}
function pointerDown(e){if(activeTool==='text'||activeTool.startsWith('shape:'))return;if(e.pointerType==='touch'&&e.isPrimary===false)return;e.preventDefault();canvas.setPointerCapture(e.pointerId);drawing=true;const p=point(e);if(activeTool==='eraser'){eraseAt(p);return}currentStroke={kind:'stroke',tool:activeTool,color:inkColor,width:activeTool==='highlighter'?10:(e.pointerType==='touch'?3.2:lineWidth),pointerType:e.pointerType,points:[p]};strokes.push(currentStroke);drawAll()}
function pointerMove(e){if(activeTool.startsWith('shape:')||!drawing||!currentStroke)return;e.preventDefault();currentStroke.points.push(point(e));drawAll()}
function pointerUp(){if(activeTool.startsWith('shape:')||!drawing)return;drawing=false;currentStroke=null;redoStack=[];scheduleSave()}
function eraseAt(p){let idx=-1;for(let i=strokes.length-1;i>=0;i--){const s=strokes[i];if(s.points?.some(q=>Math.hypot(q.x-p.x,q.y-p.y)<18)){idx=i;break}}if(idx>=0){redoStack.push(strokes.splice(idx,1)[0]);drawAll();scheduleSave()}}
canvas.addEventListener('pointerdown',pointerDown);canvas.addEventListener('pointermove',pointerMove);canvas.addEventListener('pointerup',pointerUp);canvas.addEventListener('pointercancel',pointerUp);window.addEventListener('resize',()=>{if(!$('#editorView').classList.contains('hidden'))resizeCanvas()});
$$('[data-tool]').forEach(b=>b.onclick=()=>{activeTool=b.dataset.tool;$('#typedLayer').classList.remove('typing');$$('[data-tool]').forEach(x=>x.classList.toggle('active',x===b));canvas.style.cursor=activeTool==='eraser'?'cell':'crosshair'});
$$('[data-color]').forEach(b=>{if(b.classList.contains('color'))b.onclick=()=>{inkColor=b.dataset.color;$$('.color').forEach(x=>x.classList.toggle('active',x===b))}});
$('#shapeMenuBtn').onclick=()=>$('#shapePopover').classList.toggle('hidden');$('#shapeGrid').onclick=e=>{const b=e.target.closest('[data-shape]');if(!b)return;const shape=b.dataset.shape;$('#shapePopover').classList.add('hidden');activeTool='shape:'+shape;$$('[data-tool]').forEach(x=>x.classList.remove('active'));toast('Drag on the page to draw a '+b.title.toLowerCase())};
let shapeStart=null;canvas.addEventListener('pointerdown',e=>{if(!activeTool.startsWith('shape:'))return;e.preventDefault();canvas.setPointerCapture(e.pointerId);shapeStart=point(e);drawing=true;currentStroke={kind:'shape',shape:activeTool.split(':')[1],color:inkColor,width:2.5,points:[shapeStart,shapeStart]};strokes.push(currentStroke)});canvas.addEventListener('pointermove',e=>{if(!drawing||!activeTool.startsWith('shape:')||!currentStroke)return;currentStroke.points[1]=point(e);drawAll()});canvas.addEventListener('pointerup',()=>{if(activeTool.startsWith('shape:')&&drawing){drawing=false;currentStroke=null;activeTool='pen';$$('[data-tool="pen"]').classList.add('active');scheduleSave()}});
$('#undoBtn').onclick=()=>{if(strokes.length){redoStack.push(strokes.pop());drawAll();scheduleSave()}else if($('#typedLayer').innerHTML){document.execCommand('undo')}};$('#redoBtn').onclick=()=>{if(redoStack.length){strokes.push(redoStack.pop());drawAll();scheduleSave()}else document.execCommand('redo')};$('#clearBtn').onclick=()=>{if(confirm('Clear all handwriting and shapes on this page?')){strokes=[];drawAll();scheduleSave()}};
$('#textModeBtn').onclick=()=>{$('#typedLayer').classList.add('typing');$('#typedLayer').focus();toast('Text mode on. Select a pen tool to return to handwriting.')};
function scheduleSave(){if(!currentNote)return;$('#saveStatus').textContent='● Saving…';clearTimeout(saveTimer);saveTimer=setTimeout(saveNow,650)}
async function saveNow(){if(!currentNote)return;try{await api('/notes/'+currentNote.id,{method:'PUT',body:JSON.stringify({title:$('#noteTitle').value||'Untitled note',content:`<div data-noteflow-font="${selectedTextFont}">${$('#typedLayer').innerHTML}</div>`,strokes})});$('#saveStatus').textContent='● Saved'}catch(e){$('#saveStatus').textContent='● Not saved';toast(e.message)}}
$('#noteTitle').addEventListener('input',scheduleSave);$('#typedLayer').addEventListener('input',scheduleSave);
let recognitionWorker = null;
function recognitionStatus(message, visible=true){
  const el=$('#recognitionProgress');
  if(!el)return;
  el.textContent=message;
  el.classList.toggle('hidden',!visible);
}
function handwritingCrop(){
  const ink=strokes.filter(s=>s.kind==='stroke'&&s.points?.length);
  if(!ink.length)throw new Error('Write something on the page first, then tap Convert.');
  const points=ink.flatMap(s=>s.points);
  const rect=canvas.getBoundingClientRect();
  const sx=canvas.width/rect.width, sy=canvas.height/rect.height, pad=18;
  const minX=Math.max(0,Math.floor((Math.min(...points.map(p=>p.x))-pad)*sx));
  const minY=Math.max(0,Math.floor((Math.min(...points.map(p=>p.y))-pad)*sy));
  const maxX=Math.min(canvas.width,Math.ceil((Math.max(...points.map(p=>p.x))+pad)*sx));
  const maxY=Math.min(canvas.height,Math.ceil((Math.max(...points.map(p=>p.y))+pad)*sy));
  if(maxX<=minX||maxY<=minY)throw new Error('Could not find handwriting on the page.');
  const crop=document.createElement('canvas'), scale=3;
  crop.width=Math.max(1,(maxX-minX)*scale);crop.height=Math.max(1,(maxY-minY)*scale);
  const cctx=crop.getContext('2d',{willReadFrequently:true});
  cctx.fillStyle='#fff';cctx.fillRect(0,0,crop.width,crop.height);
  cctx.drawImage(canvas,minX,minY,maxX-minX,maxY-minY,0,0,crop.width,crop.height);
  const image=cctx.getImageData(0,0,crop.width,crop.height);
  for(let i=0;i<image.data.length;i+=4){
    const gray=image.data[i]*.299+image.data[i+1]*.587+image.data[i+2]*.114;
    const enhanced=Math.max(0,Math.min(255,(gray-128)*1.45+128));
    const value=enhanced<205?0:255;
    image.data[i]=image.data[i+1]=image.data[i+2]=value;image.data[i+3]=255;
  }
  cctx.putImageData(image,0,0);
  return crop;
}
async function getRecognitionWorker(){
  if(!recognitionWorker){
    recognitionWorker=await Tesseract.createWorker('eng',1,{logger:m=>{
      if(m.status)recognitionStatus(m.status+(m.progress?' '+Math.round(m.progress*100)+'%':''));
    }});
    await recognitionWorker.setParameters({
      tessedit_pageseg_mode:Tesseract.PSM.SINGLE_BLOCK,
      preserve_interword_spaces:'1',
      user_defined_dpi:'300'
    });
  }
  return recognitionWorker;
}
$('#recognizeBtn').onclick=runRecognition;
async function runRecognition(){
  if(!strokes.some(s=>s.kind==='stroke'&&s.points?.length))
    return toast('Write something on the page first, then tap Convert.');
  $('#recognizeBtn').disabled=true;
  try{
    recognitionStatus('Preparing handwriting…');
    if(!window.Tesseract)
      throw new Error('The recognition engine did not load. Check your internet connection and refresh.');
    const scan=handwritingCrop();
    recognitionStatus('Recognizing handwriting…');
    const worker=await getRecognitionWorker();
    const result=await worker.recognize(scan);
    const text=(result.data.text||'').trim();
    if(!text){
      recognitionStatus('No clear text detected. Try writing larger and leave more space between words.');
      return;
    }
    const block=document.createElement('p');
    block.className='recognized-page-text';
    block.style.fontFamily=fontStacks[selectedTextFont]||fontStacks.Kalam;
    block.textContent=text;
    $('#typedLayer').appendChild(block);
    $('#typedLayer').classList.remove('typing');
    scheduleSave();
    recognitionStatus('Converted and added to this notebook page ✓');
    toast('Handwriting converted directly on the page.');
  }catch(e){
    recognitionStatus(e.message||'Recognition failed. Please try again.');
    toast('Could not recognize handwriting.');
  }finally{
    $('#recognizeBtn').disabled=false;
  }
}
$('#fontPicker').onchange=()=>{const font=$('#fontPicker').value;selectedTextFont=fontStacks[font]?font:'Kalam';$('#editorFontPicker').value=selectedTextFont;$('#typedLayer').style.fontFamily=fontStacks[selectedTextFont]};
$('#editorFontPicker').onchange=()=>{selectedTextFont=$('#editorFontPicker').value;$('#typedLayer').style.fontFamily=fontStacks[selectedTextFont]||fontStacks.Kalam;const sel=window.getSelection();if(sel.rangeCount&&sel.toString())document.execCommand('fontName',false,fontStacks[selectedTextFont]||fontStacks.Kalam);scheduleSave()};
$('#exportBtn').onclick=()=>{const page=$('#page');const win=window.open('','_blank');if(!win)return toast('Allow pop-ups to export this page.');win.document.write(`<html><head><title>${escapeHtml($('#noteTitle').value)}</title><style>body{font:16px Arial;line-height:1.8;padding:40px;white-space:pre-wrap}h1{font-size:24px}</style></head><body><h1>${escapeHtml($('#noteTitle').value)}</h1>${$('#typedLayer').innerHTML}<p><small>Handwriting canvas is preserved in the app. For a full-page PDF, use Share → Print → Save as PDF from Safari.</small></p></body></html>`);win.document.close();win.print()};
$('#searchBtn').onclick=()=>{const q=prompt('Search your notebooks and notes (notebook titles):');if(!q)return;const found=notebooks.filter(b=>(b.title+' '+b.subject).toLowerCase().includes(q.toLowerCase()));toast(found.length?`Found ${found.length} matching notebook${found.length===1?'':'s'}.`:'No matching notebook titles.')};
$('#menuBtn').onclick=()=>$('#sidebar').classList.toggle('open');
$('#welcomeCreate').onclick=()=>openModal('notebookModal');
if('serviceWorker' in navigator)window.addEventListener('load',()=>navigator.serviceWorker.register('/sw.js').catch(()=>{}));
load();
