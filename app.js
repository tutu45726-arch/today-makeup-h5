const MODEL_URL=new URL('./vendor/mediapipe/face_landmarker.task',import.meta.url).href;
const WASM_URL=new URL('./vendor/mediapipe/wasm',import.meta.url).href;
const LIB_URL=new URL('./vendor/mediapipe/vision_bundle.mjs',import.meta.url).href;

const FACE_ORDER=['鹅蛋脸','圆脸','方脸','长脸','心形脸','菱形脸'];
const PROFILES={
  '鹅蛋脸':{v:[1.42,.86,.75],summary:'整体比例均衡，颧骨略宽，下颌收窄自然。'},
  '圆脸':{v:[1.24,.88,.84],summary:'脸部长宽较接近，轮廓柔和，下颌圆润。'},
  '方脸':{v:[1.27,.89,.90],summary:'额头、颧骨与下颌宽度接近，轮廓更有力量感。'},
  '长脸':{v:[1.60,.86,.77],summary:'纵向比例较突出，面部线条修长清晰。'},
  '心形脸':{v:[1.38,.92,.65],summary:'上半脸较舒展，下颌明显收窄，视觉重心偏上。'},
  '菱形脸':{v:[1.43,.76,.69],summary:'颧骨较突出，额头与下颌相对收窄，轮廓立体。'}
};
const ADVICE={
  '鹅蛋脸':{makeup:['自然弧形眉<br>轻薄底妆<br>颧骨外侧提亮<br>豆沙或裸粉唇','避免同时强化所有五官<br>修容不必过重'],hair:['法式层次长发<br>轻盈八字刘海<br>低马尾与松弛盘发','避免厚重发量遮住完整轮廓'],color:['雾霾蓝','鼠尾草绿','灰粉','豆沙玫瑰'],outfit:['利落领口<br>纵横比例均衡<br>柔软垂坠材质','避免造型重点过多、失去留白']},
  '圆脸':{makeup:['微挑眉峰<br>斜向腮红<br>眼尾适度延伸<br>下颌轻修容','避免横向大面积腮红<br>过粗平眉'],hair:['锁骨层次发<br>偏分或八字刘海<br>高颅顶低马尾','避免齐下巴内扣<br>贴头皮中分'],color:['雾霾蓝','冷灰','灰粉','莓果色'],outfit:['V 领或方领<br>纵向线条<br>利落肩线','避免高领与圆领叠加横向膨胀']},
  '方脸':{makeup:['柔和弧形眉<br>斜向晕染腮红<br>圆润眼妆<br>下颌边缘轻扫修容','避免棱角分明的粗眉<br>深色块状修容'],hair:['大弧度波浪<br>脸侧柔软碎发<br>中长层次剪裁','避免齐下颌一刀切<br>过直厚重齐刘海'],color:['奶咖灰','柔雾粉','蓝灰','梅子色'],outfit:['柔软领型<br>曲线剪裁<br>垂顺材质','避免硬挺方肩与高对比几何叠加']},
  '长脸':{makeup:['平缓自然眉<br>横向腮红<br>卧蚕与下眼影<br>降低额头视觉高度','避免眉峰过高<br>鼻影拉得过长'],hair:['法式刘海<br>两侧蓬松卷度<br>肩上或锁骨发','避免超长贴直发<br>过高丸子头'],color:['灰粉','柔白','雾蓝','莓果棕'],outfit:['横向领口<br>层次叠穿<br>上短下长适度平衡','避免全身单一细长线条'],},
  '心形脸':{makeup:['自然平缓眉<br>面中柔和腮红<br>下唇适度强调<br>下颌减少深色修容','避免额头高光过强<br>眼妆过度上扬'],hair:['下颌处有蓬度<br>侧分波浪<br>空气或法式刘海','避免高颅顶贴脸直发<br>顶部体积过大'],color:['鼠尾草绿','浅灰紫','冷茶棕','玫瑰色'],outfit:['下部有分量的廓形<br>柔和领口<br>精致耳饰','避免肩颈装饰过度集中'],},
  '菱形脸':{makeup:['舒展平眉<br>太阳穴轻提亮<br>腮红靠内柔化<br>唇部适度增加存在感','避免颧骨高光过亮<br>修容压深太阳穴'],hair:['太阳穴有蓬度<br>长刘海或八字刘海<br>柔和波浪层次','避免两侧紧贴<br>颧骨处突然截断'],color:['雾紫','灰蓝','豆沙','黑茶色'],outfit:['柔和肩线<br>圆润配饰<br>中等对比配色','避免尖锐饰品与硬朗切割线叠加']}
};

const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
let sourceImage=null, sourceUrl='demo_portrait_ai.png', landmarker=null, currentResult=null, cancelled=false;
let tutorials=[],baseTutorials=[],tutorialLoadPromise=null,creators=[],creatorLoadPromise=null,selectedScene='通勤',selectedCategory='全部',semanticExtractor=null,semanticEnabled=false,importDrafts=[];

function go(id){$$('.screen').forEach(x=>x.classList.remove('active'));$('#'+id).classList.add('active');window.scrollTo({top:0,behavior:'instant'})}
$$('[data-go]').forEach(b=>b.addEventListener('click',()=>{if(b.dataset.go==='demoResult'){renderDemo();go('result')}else go(b.dataset.go)}));
function toast(message){const t=$('#toast');t.textContent=message;t.classList.add('show');setTimeout(()=>t.classList.remove('show'),2200)}

const canvas=$('#previewCanvas'),ctx=canvas.getContext('2d',{willReadFrequently:true});
$('#albumInput').addEventListener('change',handlePhotoInput);$('#cameraInput').addEventListener('change',handlePhotoInput);
async function handlePhotoInput(e){
  const file=e.target.files?.[0];if(!file)return;if(file.size>25*1024*1024){toast('照片请小于 25MB');e.target.value='';return}if(file.type&&!file.type.startsWith('image/')){toast('请选择照片文件');e.target.value='';return}
  if(sourceUrl.startsWith('blob:'))URL.revokeObjectURL(sourceUrl);const nextUrl=URL.createObjectURL(file);
  try{sourceUrl=nextUrl;await loadPreview(sourceUrl);$('#fileMeta').textContent=`已选择：${file.name} · ${Math.max(1,Math.round(file.size/1024))}KB`;toast('照片已载入，可以开始分析')}
  catch(err){console.error(err);URL.revokeObjectURL(nextUrl);sourceUrl='demo_portrait_ai.png';sourceImage=null;$('#uploadBox').classList.remove('has');updateAnalyzeState();$('#fileMeta').textContent='无法读取这张照片。若为 HEIC 格式，请在相册中导出或转换为 JPG 后重试。';toast('照片格式暂不受当前浏览器支持')}
}
$('#demoBtn').addEventListener('click',async()=>{if(sourceUrl.startsWith('blob:'))URL.revokeObjectURL(sourceUrl);sourceUrl='demo_portrait_ai.png';await loadPreview(sourceUrl);$('#fileMeta').textContent='当前使用：AI 生成标准正脸示例';$('#consent').checked=true;updateAnalyzeState()});
$('#consent').addEventListener('change',updateAnalyzeState);
function updateAnalyzeState(){$('#analyzeBtn').disabled=!(sourceImage&&$('#consent').checked)}

async function loadPreview(url){
  const img=new Image();img.decoding='async';img.src=url;await img.decode();sourceImage=img;
  const max=1200,scale=Math.min(1,max/Math.max(img.naturalWidth,img.naturalHeight));canvas.width=Math.round(img.naturalWidth*scale);canvas.height=Math.round(img.naturalHeight*scale);ctx.drawImage(img,0,0,canvas.width,canvas.height);
  $('#uploadBox').classList.add('has');const q=checkImageQuality(ctx,canvas.width,canvas.height);const box=$('#qualityBox');box.hidden=false;box.className='quality '+(q.warn?'warn':'');box.textContent=q.text;updateAnalyzeState();
}
function checkImageQuality(c,w,h){
  const sw=Math.min(w,220),sh=Math.min(h,220),tmp=document.createElement('canvas');tmp.width=sw;tmp.height=sh;const tc=tmp.getContext('2d',{willReadFrequently:true});tc.drawImage(canvas,0,0,sw,sh);const d=tc.getImageData(0,0,sw,sh).data;let sum=0,sum2=0,n=d.length/4;for(let i=0;i<d.length;i+=4){const y=.2126*d[i]+.7152*d[i+1]+.0722*d[i+2];sum+=y;sum2+=y*y}const mean=sum/n,sd=Math.sqrt(Math.max(0,sum2/n-mean*mean));if(mean<55)return{warn:true,text:'照片整体偏暗，建议换到自然光环境再拍。'};if(mean>220)return{warn:true,text:'照片可能过曝，面部轮廓会不够清楚。'};if(sd<28)return{warn:true,text:'照片对比较低，请确认面部清晰、没有雾化滤镜。'};return{warn:false,text:'✓ 基础光线检查通过，分析时还会检查正脸与遮挡情况。'}
}

$('#analyzeBtn').addEventListener('click',runAnalysis);$('#cancelBtn').addEventListener('click',()=>{cancelled=true;go('upload')});
async function getLandmarker(){
  if(landmarker)return landmarker;const vision=await import(LIB_URL);const files=await vision.FilesetResolver.forVisionTasks(WASM_URL);
  try{return landmarker=await vision.FaceLandmarker.createFromOptions(files,{baseOptions:{modelAssetPath:MODEL_URL,delegate:'GPU'},runningMode:'IMAGE',numFaces:2,minFaceDetectionConfidence:.4,minFacePresenceConfidence:.4})}
  catch(e){return landmarker=await vision.FaceLandmarker.createFromOptions(files,{baseOptions:{modelAssetPath:MODEL_URL,delegate:'CPU'},runningMode:'IMAGE',numFaces:2,minFaceDetectionConfidence:.35,minFacePresenceConfidence:.35})}
}
async function runAnalysis(){
  cancelled=false;$('#scanImage').src=sourceUrl;go('loading');setProgress(12,'正在准备分析模型','正在设备本地加载检测组件…');
  try{const model=await getLandmarker();if(cancelled)return;setProgress(42,'正在定位面部关键点','检查正脸角度与面部轮廓…');await pause(80);const result=model.detect(canvas);if(cancelled)return;
    if(!result.faceLandmarks?.length)return showError('没有检测到清晰正脸','请换一张光线均匀、无遮挡的正脸照片。',['正脸平视镜头','露出额头、颧骨和下颌','确认照片中没有滤镜或大面积阴影']);
    if(result.faceLandmarks.length>1)return showError('检测到多张脸','请使用只有你本人的单人照片。',['裁剪掉背景中的其他人脸','使用距离更近的半身或证件式自拍']);
    const lm=result.faceLandmarks[0],pose=checkPose(lm);if(!pose.ok)return showError('拍摄角度不够正','脸部角度会影响长宽比例，请重新拍摄。',pose.tips);
    setProgress(70,'正在计算脸型比例','比较脸长、额头、颧骨与下颌…');await pause(180);currentResult=classify(lm);setProgress(92,'正在生成造型建议','匹配妆容与发型规则…');await pause(250);if(cancelled)return;renderResult(currentResult);setProgress(100,'分析完成','');await pause(180);go('result');
  }catch(err){console.error(err);showError('分析组件加载失败','请刷新页面后重试，或更换最新版浏览器。',['确认网络连接正常','建议使用最新版 Chrome、Edge 或 Safari','也可以先用 AI 示例人像验证分析功能'])}
}
function setProgress(v,title,text){$('#progressBar').style.width=v+'%';$('#loadingTitle').textContent=title;$('#loadingText').textContent=text}
function pause(ms){return new Promise(r=>setTimeout(r,ms))}
function showError(title,text,tips){$('#errorTitle').textContent=title;$('#errorText').textContent=text;$('#errorTips').innerHTML=tips.map(x=>`<div>· ${x}</div>`).join('');go('error')}
function p(lm,i){return lm[i]}function dist(a,b){return Math.hypot(a.x-b.x,a.y-b.y)}
function checkPose(lm){const left=p(lm,234),right=p(lm,454),nose=p(lm,1),e1=p(lm,33),e2=p(lm,263),w=dist(left,right),off=Math.abs(dist(nose,left)-dist(nose,right))/w,tilt=Math.abs(Math.atan2(e2.y-e1.y,e2.x-e1.x)*180/Math.PI);const tips=[];if(off>.18)tips.push('脸部偏向一侧，请正对镜头');if(tilt>9)tips.push('头部有些倾斜，请保持双眼水平');return{ok:off<=.18&&tilt<=9,tips}}
function classify(lm){
  const length=dist(p(lm,10),p(lm,152)),cheek=dist(p(lm,234),p(lm,454)),forehead=dist(p(lm,127),p(lm,356)),jaw=dist(p(lm,172),p(lm,397));const v=[length/cheek,forehead/cheek,jaw/cheek];
  const raw=FACE_ORDER.map(name=>{const t=PROFILES[name].v;const d=Math.sqrt(((v[0]-t[0])/.24)**2+((v[1]-t[1])/.13)**2+((v[2]-t[2])/.15)**2);return{name,raw:Math.exp(-.72*d)}}).sort((a,b)=>b.raw-a.raw);const max=raw[0].raw;raw.forEach((x,i)=>x.score=Math.max(18,Math.round(42+50*(x.raw/max)-i*2)));raw.sort((a,b)=>b.score-a.score);
  const primary=raw[0].name,secondary=raw[1].score>=raw[0].score-8?raw[1].name:null;return{primary,secondary,scores:raw,metrics:{ratio:v[0],forehead:v[1],jaw:v[2],symmetry:1-Math.abs(dist(p(lm,1),p(lm,234))-dist(p(lm,1),p(lm,454)))/cheek},manual:false}
}
function renderDemo(){currentResult={primary:'鹅蛋脸',secondary:'圆脸',scores:[{name:'鹅蛋脸',score:82},{name:'圆脸',score:73},{name:'心形脸',score:52},{name:'长脸',score:43},{name:'菱形脸',score:35},{name:'方脸',score:29}],metrics:{ratio:1.42,forehead:.87,jaw:.76,symmetry:.94},demo:true};sourceUrl='demo_portrait_ai.png';renderResult(currentResult)}
function displayName(r){return r.secondary?r.primary.replace('脸','')+'偏'+r.secondary:r.primary}
function renderResult(r){
  $('#resultImage').src=sourceUrl;$('#faceName').textContent=displayName(r);$('#faceSummary').textContent=PROFILES[r.primary].summary;$('#confidence').textContent=(r.manual?'已手动修正':'匹配度 '+r.scores[0].score+'%');
  $('#scores').innerHTML=r.scores.map(x=>`<div class="scoreRow"><b>${x.name}</b><div class="scoreTrack"><i style="width:${x.score}%"></i></div><span>${x.score}%</span></div>`).join('');
  const ratioLabel=r.metrics.ratio<1.32?'偏短':r.metrics.ratio>1.52?'偏长':'均衡', jawLabel=r.metrics.jaw>.84?'较宽':r.metrics.jaw<.7?'收窄':'适中', foreheadLabel=r.metrics.forehead>.9?'舒展':r.metrics.forehead<.8?'偏窄':'适中';
  $('#metrics').innerHTML=`<div class="metric"><b>${r.metrics.ratio.toFixed(2)}</b><span>脸长 / 颧骨宽 · ${ratioLabel}</span></div><div class="metric"><b>${Math.round(r.metrics.forehead*100)}%</b><span>额头相对宽度 · ${foreheadLabel}</span></div><div class="metric"><b>${Math.round(r.metrics.jaw*100)}%</b><span>下颌相对宽度 · ${jawLabel}</span></div><div class="metric"><b>${Math.round(r.metrics.symmetry*100)}%</b><span>正脸对称参考</span></div>`;renderAdvice(r.primary);renderChoices(r.primary);ensureTutorials().then(renderTutorials)
}
function renderAdvice(name){const a=ADVICE[name];$('#makeup').innerHTML=boxes(a.makeup);$('#hair').innerHTML=boxes(a.hair);$('#outfit').innerHTML=boxes(a.outfit);$('#color').innerHTML=`<div class="card"><div class="cardHead"><h3>适合尝试的柔和色</h3><span>演示色卡</span></div><div class="palette">${a.color.map((x,i)=>`<div><div class="swatch" style="background:${['#aebccd','#a8b19d','#c9b6ba','#ad747d'][i]}"></div><span>${x}</span></div>`).join('')}</div><p class="sub" style="margin:15px 0 0">色彩结果暂未使用肤色像素判断，V3.1 先根据脸型展示界面与规则。</p></div>`}
function boxes(v){return `<div class="adviceGrid"><div class="adviceBox good"><h4>✓ 更适合</h4><p>${v[0]}</p></div><div class="adviceBox avoid"><h4>△ 谨慎选择</h4><p>${v[1]}</p></div></div>`}
$$('.tabs button').forEach(b=>b.addEventListener('click',()=>{$$('.tabs button').forEach(x=>x.classList.remove('active'));$$('.advice').forEach(x=>x.classList.remove('active'));b.classList.add('active');$('#'+b.dataset.tab).classList.add('active')}));

function renderChoices(selected){$('#faceChoices').innerHTML=FACE_ORDER.map(x=>`<button class="faceChoice ${x===selected?'selected':''}" data-face="${x}">${x}</button>`).join('');$$('.faceChoice').forEach(b=>b.addEventListener('click',()=>applyManual(b.dataset.face)))}
$('#editFaceBtn').addEventListener('click',()=>{$('#faceModal').classList.add('open');$('#faceModal').setAttribute('aria-hidden','false')});$('#closeModal').addEventListener('click',closeModal);$('#faceModal').addEventListener('click',e=>{if(e.target.id==='faceModal')closeModal()});function closeModal(){$('#faceModal').classList.remove('open');$('#faceModal').setAttribute('aria-hidden','true')}
function applyManual(name){currentResult.primary=name;currentResult.secondary=null;currentResult.manual=true;currentResult.scores=currentResult.scores.map(x=>({...x,score:x.name===name?100:Math.min(x.score,70)})).sort((a,b)=>b.score-a.score);renderResult(currentResult);closeModal();toast('已按你的选择更新建议')}
$('#clearBtn').addEventListener('click',clearData);function clearData(){if(sourceUrl.startsWith('blob:'))URL.revokeObjectURL(sourceUrl);sourceImage=null;sourceUrl='demo_portrait_ai.png';currentResult=null;ctx.clearRect(0,0,canvas.width,canvas.height);canvas.width=canvas.height=0;$('#uploadBox').classList.remove('has');$('#albumInput').value='';$('#cameraInput').value='';$('#fileMeta').textContent='支持 JPG、PNG、WEBP；部分设备的 HEIC 照片需先转换为 JPG。';$('#consent').checked=false;$('#qualityBox').hidden=true;updateAnalyzeState();go('home');toast('当前照片与结果已清除')}
$('#saveBtn').addEventListener('click',()=>toast('V3.4.1 暂不保存人脸报告，可使用系统截图留存'));

const TUTORIALS_URL=new URL('./data/tutorials.json',import.meta.url).href;
const CREATORS_URL=new URL('./data/creators.json',import.meta.url).href;
const TRANSFORMERS_URL=new URL('./vendor/transformers/transformers.min.js',import.meta.url).href;
const TRANSFORMERS_WASM_URL=new URL('./vendor/transformers/',import.meta.url).href;
const SEMANTIC_MODEL='Xenova/paraphrase-multilingual-MiniLM-L12-v2';

function ensureTutorials(){
  if(tutorials.length)return Promise.resolve(tutorials);
  if(!tutorialLoadPromise)tutorialLoadPromise=fetch(TUTORIALS_URL).then(r=>{if(!r.ok)throw new Error('教程库读取失败');return r.json()}).then(data=>{baseTutorials=data;return rebuildTutorials()}).catch(e=>{console.error(e);$('#tutorialList').innerHTML='<div class="emptyState">教程库读取失败，请通过“打开网站.vbs”重新启动。</div>';return[]});
  return tutorialLoadPromise;
}
function ensureCreators(){
  if(creators.length)return Promise.resolve(creators);
  if(!creatorLoadPromise)creatorLoadPromise=fetch(CREATORS_URL).then(r=>{if(!r.ok)throw new Error('博主来源库读取失败');return r.json()}).then(data=>{creators=Array.isArray(data)?data:[];return creators}).catch(e=>{console.error(e);creators=[];return[]});
  return creatorLoadPromise;
}
function getCustomTutorials(){try{const data=JSON.parse(localStorage.getItem('todayMakeupCustomTutorials')||'[]');return Array.isArray(data)?data:[]}catch{return[]}}
function rebuildTutorials(){const map=new Map();[...baseTutorials,...getCustomTutorials()].forEach(x=>{if(x?.share_url&&!map.has(x.share_url))map.set(x.share_url,x)});tutorials=[...map.values()];return tutorials}
function getInactiveIds(){try{return JSON.parse(localStorage.getItem('todayMakeupInactiveTutorials')||'{}')}catch{return{}}}
function getPreferences(){try{return JSON.parse(localStorage.getItem('todayMakeupTutorialPrefs')||'{}')}catch{return{}}}
function savePreference(id,value){const prefs=getPreferences();if(prefs[id]===value)delete prefs[id];else prefs[id]=value;localStorage.setItem('todayMakeupTutorialPrefs',JSON.stringify(prefs));renderTutorials()}
function tutorialText(item){return [item.title,...item.categories,...item.topics,...item.face_shapes,...item.feature_tags,...item.goals,...item.scenes,item.difficulty].join('，')}
function needTerms(text){const clean=text.trim().toLowerCase();if(!clean)return[];const split=clean.split(/[\s,，。;；、]+/).filter(Boolean);if(split.length>1)return split;const terms=[clean];for(let i=0;i<clean.length-1&&terms.length<9;i++)terms.push(clean.slice(i,i+2));return[...new Set(terms.filter(x=>x.length>1))]}
function scoreTutorial(item){
  const r=currentResult||{primary:'鹅蛋脸',secondary:null};const prefs=getPreferences();let score=18,reasons=[];
  if(item.face_shapes?.includes(r.primary)){score+=30;reasons.push(`${r.primary}匹配`)}else if(!item.face_shapes?.length){score+=9;reasons.push('脸型通用')}
  if(r.secondary&&item.face_shapes?.includes(r.secondary)){score+=10;reasons.push(`兼顾${r.secondary}`)}
  if(item.scenes?.includes(selectedScene)){score+=19;reasons.push(`${selectedScene}场景匹配`)}
  const difficulty=$('#difficultyFilter').value;if(difficulty!=='全部'&&item.difficulty===difficulty){score+=8;reasons.push(`${difficulty}难度匹配`)}
  const query=$('#needInput').value;const hay=tutorialText(item).toLowerCase();const hits=needTerms(query).filter(x=>hay.includes(x)).length;if(hits){score+=Math.min(16,hits*4);reasons.push('文字需求匹配')}
  if(semanticEnabled&&Number.isFinite(item._semantic)){score+=Math.max(0,item._semantic)*25;if(item._semantic>.42)reasons.push('开源语义匹配')}
  if(prefs[item.id]==='like'){score+=15;reasons.push('符合历史偏好')}if(prefs[item.id]==='dislike')score-=30;
  return{score:Math.max(1,Math.min(99,Math.round(score))),reasons:reasons.slice(0,3)}
}
function filteredTutorials(){
  const maxMinutes=Number($('#durationFilter').value),inactive=getInactiveIds();return tutorials.filter(item=>!inactive[item.id]&&(selectedCategory==='全部'||item.categories.includes(selectedCategory))&&(!maxMinutes||!item.duration_minutes||item.duration_minutes<=maxMinutes)).map(item=>({...item,...scoreTutorial(item)})).sort((a,b)=>b.score-a.score||a.id.localeCompare(b.id)).slice(0,12)
}
function escapeHtml(value){return String(value??'').replace(/[&<>'"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;',"'":'&#39;','"':'&quot;'}[c]))}
function renderTutorials(){
  if(!tutorials.length)return;const list=filteredTutorials();$('#recommendCount').textContent=`从 ${tutorials.length} 条内容中展示 ${list.length} 条`;
  if(!list.length){$('#tutorialList').innerHTML='<div class="emptyState">暂时没有符合筛选条件的教程。<br>可以放宽时间或类别限制。</div>';return}
  const prefs=getPreferences();$('#tutorialList').innerHTML=list.map((item,index)=>`<article class="videoCard"><div class="videoHead"><div class="videoIndex">${String(index+1).padStart(2,'0')}</div><div class="videoTitle">${escapeHtml(item.title)}</div><div class="matchBadge">${item.score}%</div></div>${item.creator?`<div class="creatorByline">来自 · ${escapeHtml(item.creator)}</div>`:''}<div class="videoReason">推荐理由：${escapeHtml(item.reasons.join(' · ')||'内容与当前需求接近')}</div><div class="videoMeta">${[...item.categories,item.difficulty,item.duration_minutes?item.duration_minutes+'分钟':null].filter(Boolean).map(x=>`<span>${escapeHtml(x)}</span>`).join('')}</div><div class="videoActions"><button data-copy="${escapeHtml(item.id)}">复制抖音链接</button><a href="${escapeHtml(item.share_url)}" target="_blank" rel="noopener">打开抖音</a></div><div class="feedbackRow"><button class="${prefs[item.id]==='like'?'selected':''}" data-pref="like" data-id="${escapeHtml(item.id)}">♡ 适合我</button><button class="${prefs[item.id]==='dislike'?'selected':''}" data-pref="dislike" data-id="${escapeHtml(item.id)}">× 不适合</button><button data-invalid="${escapeHtml(item.id)}">⚑ 链接失效</button></div></article>`).join('')
}

$('#sceneFilters').addEventListener('click',e=>{const b=e.target.closest('button[data-scene]');if(!b)return;selectedScene=b.dataset.scene;$$('#sceneFilters button').forEach(x=>x.classList.toggle('active',x===b));renderTutorials()});
$('#categoryFilters').addEventListener('click',e=>{const b=e.target.closest('button[data-category]');if(!b)return;selectedCategory=b.dataset.category;$$('#categoryFilters button').forEach(x=>x.classList.toggle('active',x===b));renderTutorials()});
$('#difficultyFilter').addEventListener('change',renderTutorials);$('#durationFilter').addEventListener('change',renderTutorials);
$('#ruleRecommendBtn').addEventListener('click',()=>{semanticEnabled=false;tutorials.forEach(x=>delete x._semantic);$('#modelStatus').textContent='当前使用：脸型＋场景规则推荐';renderTutorials();openTutorialTab();toast('规则推荐已更新')});
$('#needInput').addEventListener('keydown',e=>{if(e.key==='Enter'){$('#ruleRecommendBtn').click()}});
$('#tutorialList').addEventListener('click',async e=>{const copy=e.target.closest('[data-copy]');if(copy){const item=tutorials.find(x=>x.id===copy.dataset.copy);if(item){try{await navigator.clipboard.writeText(item.share_url)}catch{const t=document.createElement('textarea');t.value=item.share_url;document.body.appendChild(t);t.select();document.execCommand('copy');t.remove()}toast('抖音链接已复制')}}const pref=e.target.closest('[data-pref]');if(pref)savePreference(pref.dataset.id,pref.dataset.pref);const invalid=e.target.closest('[data-invalid]');if(invalid){const state=getInactiveIds();state[invalid.dataset.invalid]=true;localStorage.setItem('todayMakeupInactiveTutorials',JSON.stringify(state));renderTutorials();toast('已隐藏失效链接，可在教程库中恢复')}});
$('#resetFeedbackBtn').addEventListener('click',()=>{localStorage.removeItem('todayMakeupTutorialPrefs');renderTutorials();toast('个人推荐偏好已重置')});
function openTutorialTab(){const b=$('.tabs button[data-tab="tutorial"]');if(!b)return;$$('.tabs button').forEach(x=>x.classList.remove('active'));$$('.advice').forEach(x=>x.classList.remove('active'));b.classList.add('active');$('#tutorial').classList.add('active')}

$('#semanticBtn').addEventListener('click',runSemanticRecommendation);
async function runSemanticRecommendation(){
  const button=$('#semanticBtn'),status=$('#modelStatus');button.disabled=true;button.classList.add('aiPulse');openTutorialTab();await ensureTutorials();
  try{
    status.textContent='正在加载开源多语言语义模型，首次使用可能需要几分钟…';
    if(!semanticExtractor){const tf=await import(TRANSFORMERS_URL);tf.env.allowLocalModels=false;tf.env.allowRemoteModels=true;tf.env.useBrowserCache=true;tf.env.backends.onnx.wasm.wasmPaths=TRANSFORMERS_WASM_URL;semanticExtractor=await tf.pipeline('feature-extraction',SEMANTIC_MODEL,{dtype:'q8',progress_callback:p=>{if(p.status==='progress'&&p.progress)status.textContent=`正在下载开源模型：${Math.round(p.progress)}%`}})}
    const query=[currentResult?.primary,currentResult?.secondary,selectedScene,$('#difficultyFilter').value,$('#needInput').value||'适合我的妆容发型穿搭'].filter(Boolean).join('，');status.textContent='正在设备本地理解需求并排序…';
    const texts=[query,...tutorials.map(tutorialText)];const output=await semanticExtractor(texts,{pooling:'mean',normalize:true});const dim=output.dims[output.dims.length-1],data=output.data;for(let i=0;i<tutorials.length;i++){let dot=0;for(let j=0;j<dim;j++)dot+=data[j]*data[(i+1)*dim+j];tutorials[i]._semantic=dot}
    semanticEnabled=true;status.textContent='已启用：开源语义模型＋脸型场景规则；需求文字仅在当前设备处理';renderTutorials();toast('开源语义精选已完成')
  }catch(err){console.error(err);semanticEnabled=false;status.textContent='语义模型暂时不可用，已自动退回脸型＋场景规则推荐';renderTutorials();toast('已自动使用规则推荐')}
  finally{button.disabled=false;button.classList.remove('aiPulse')}
}

function makeCustomId(url){let h=2166136261;for(let i=0;i<url.length;i++){h^=url.charCodeAt(i);h=Math.imul(h,16777619)}return'custom_'+(h>>>0).toString(36)}
function uniq(values){return[...new Set(values.filter(Boolean))]}
function inferTutorial(raw,url){
  const firstChinese=raw.search(/[\u3400-\u9fff]/),clean=(firstChinese>=0?raw.slice(firstChinese):raw).replace(/复制此链接[\s\S]*$/,'').trim(),title=(clean.split('#')[0].trim()||'抖音教程').slice(0,90),text=clean.toLowerCase();
  const categories=[];if(/穿搭|ootd|搭配|基础款|衣服|风格穿/.test(text))categories.push('穿搭');if(/发型|刘海|头发|卷发|马尾|盘发/.test(text))categories.push('发型');if(/配色|色彩|颜色/.test(text))categories.push('色彩');if(/妆|修容|黑眼圈|泪沟|遮瑕|底妆|眼影|腮红|眉|口红|美瞳/.test(text)||!categories.length)categories.push('妆容');
  const faceShapes=[];if(/方圆脸/.test(text))faceShapes.push('方脸','圆脸');else{if(/方脸/.test(text))faceShapes.push('方脸');if(/圆脸/.test(text))faceShapes.push('圆脸')}if(/菱形脸|高颧骨/.test(text))faceShapes.push('菱形脸');if(/长脸|长中庭/.test(text))faceShapes.push('长脸');if(/心形脸/.test(text))faceShapes.push('心形脸');if(/鹅蛋脸/.test(text))faceShapes.push('鹅蛋脸');
  const topicRules=[[/修容/,'修容'],[/遮瑕|黑眼圈|眼袋|泪沟/,'遮瑕'],[/眼妆|眼影|猫猫妆/,'眼妆'],[/韩妆|韩系/,'韩系妆容'],[/淡妆|淡颜/,'淡妆'],[/全妆|跟练/,'全妆跟练'],[/通勤/,'通勤搭配'],[/配色|色彩/,'色彩搭配'],[/基础款/,'基础款穿搭'],[/发型/,'发型搭配'],[/上镜|拍照/,'上镜造型'],[/新中式/,'新中式']];
  const topics=topicRules.filter(([re])=>re.test(text)).map(([,v])=>v);const features=[];if(/高颧骨/.test(text))features.push('高颧骨');if(/阔面/.test(text))features.push('阔面');if(/长中庭/.test(text))features.push('长中庭');if(/扁平脸/.test(text))features.push('扁平脸');if(/戴眼镜|镜框/.test(text))features.push('戴眼镜');if(/新手|零基础|0基础/.test(text))features.push('零基础');
  const goals=[];if(/显脸小|瘦脸/.test(text))goals.push('显脸小');if(/上镜/.test(text))goals.push('拍照上镜');if(/高级|贵气|老钱/.test(text))goals.push('提升高级感');if(/清透|清爽/.test(text))goals.push('清透轻盈');if(/气色|明媚/.test(text))goals.push('提升气色');if(/配色|色彩/.test(text))goals.push('提升配色协调度');if(/基础款/.test(text))goals.push('提升基础款质感');if(!goals.length)goals.push('提升整体完成度');
  const scenes=[];if(/通勤|上班|工作/.test(text))scenes.push('通勤');if(/约会/.test(text))scenes.push('约会');if(/拍照|上镜|毕业照/.test(text))scenes.push('拍照');if(/出游|旅行|五一/.test(text))scenes.push('出游');if(/聚会|派对/.test(text))scenes.push('聚会');if(/正式|活动照/.test(text))scenes.push('正式场合');if(!scenes.length)scenes.push('日常');
  const durationMatch=text.match(/(\d{1,3})\s*(?:min|mins|分钟)/i),difficulty=/新手|零基础|0基础|保姆级|简单/.test(text)?'新手':'进阶';return{id:makeCustomId(url),platform:'douyin',title,share_url:url,categories:uniq(categories),topics:uniq(topics.length?topics:categories.map(x=>x+'教程')),face_shapes:uniq(faceShapes),feature_tags:uniq(features.length?features:['通用']),goals:uniq(goals),scenes:uniq(scenes),difficulty,...(durationMatch?{duration_minutes:Number(durationMatch[1])}:{}),source_status:'个人导入，待人工复核',raw_share_text:clean}
}
function parseShareText(text){
  const matches=[...text.matchAll(/https:\/\/v\.douyin\.com\/[A-Za-z0-9_-]+\/?/g)],existing=new Set(tutorials.map(x=>x.share_url)),seen=new Set(),result=[];let previousEnd=0;
  for(const match of matches){let segment=text.slice(previousEnd,match.index);segment=segment.split(/直接观看视频[！!]?/).pop().replace(/复制此链接[\s\S]*?$/,'').trim();const url=match[0].replace(/[，。！!]+$/,'');const item=inferTutorial(segment,url);item._duplicate=existing.has(url)||seen.has(url);seen.add(url);result.push(item);previousEnd=match.index+match[0].length}
  return result
}
function renderDrafts(){
  $('#importPreviewCard').hidden=!importDrafts.length;$('#draftCount').textContent=`${importDrafts.length} 条`;$('#semanticTagBtn').disabled=!importDrafts.length;$('#draftList').innerHTML=importDrafts.map((x,i)=>`<div class="draftItem"><div class="draftHead"><b>${escapeHtml(x.title)}</b><button data-remove-draft="${i}">移除</button></div><div class="draftUrl">${escapeHtml(x.share_url)}</div><div class="tagRow">${x._duplicate?'<span class="duplicateTag">重复链接</span>':''}${[...x.categories,...x.face_shapes,...x.scenes,x.difficulty].map(t=>`<span>${escapeHtml(t)}</span>`).join('')}</div></div>`).join('')
}
function renderLibrary(){
  rebuildTutorials();const custom=getCustomTutorials(),inactive=getInactiveIds(),inactiveCount=Object.keys(inactive).length;$('#libraryStats').innerHTML=`<div class="statBox"><b>${tutorials.length}</b><span>教程总数</span></div><div class="statBox"><b>${creators.length}</b><span>来源博主</span></div><div class="statBox"><b>${custom.length}</b><span>个人新增</span></div><div class="statBox"><b>${inactiveCount}</b><span>已标失效</span></div>`;$('#customCount').textContent=`${custom.length} 条`;$('#creatorCount').textContent=`${creators.length} 位`;
  $('#creatorList').innerHTML=creators.length?creators.map(x=>`<div class="creatorItem"><div><b>${escapeHtml(x.name)}</b><span>精选 ${x.selected_tutorials} 条 · 扫描 ${x.scanned_public_works} 条公开作品</span></div><a href="${escapeHtml(x.share_url)}" target="_blank" rel="noopener">查看主页</a></div>`).join(''):'<div class="customEmpty">暂时没有博主来源。</div>';
  $('#customList').innerHTML=custom.length?custom.map(x=>`<div class="customItem"><div class="customHead"><b>${escapeHtml(x.title)}</b><span>${inactive[x.id]?'已停用':'使用中'}</span></div><div class="customUrl">${escapeHtml(x.share_url)}</div><div class="tagRow">${[...x.categories,...x.face_shapes,...x.scenes].map(t=>`<span>${escapeHtml(t)}</span>`).join('')}</div><div class="customActions"><button data-toggle-custom="${escapeHtml(x.id)}">${inactive[x.id]?'恢复':'停用'}</button><button class="deleteCustom" data-delete-custom="${escapeHtml(x.id)}">删除</button></div></div>`).join(''):'<div class="customEmpty">还没有个人新增内容。<br>在上方粘贴抖音分享文字即可批量加入。</div>';renderTutorials()
}

$('#manageLibraryBtn').addEventListener('click',async()=>{await Promise.all([ensureTutorials(),ensureCreators()]);renderLibrary();go('library')});$('#libraryBack').addEventListener('click',()=>{renderTutorials();go('result');openTutorialTab()});
$('#parseSharesBtn').addEventListener('click',async()=>{await ensureTutorials();importDrafts=parseShareText($('#sharePaste').value);renderDrafts();const unique=importDrafts.filter(x=>!x._duplicate).length;$('#taggingStatus').textContent=importDrafts.length?`识别 ${importDrafts.length} 条，其中 ${unique} 条可新增；已完成关键词自动标签`:'没有识别到 v.douyin.com 分享链接';toast(importDrafts.length?'分享内容解析完成':'没有找到抖音短链接')});
$('#draftList').addEventListener('click',e=>{const b=e.target.closest('[data-remove-draft]');if(!b)return;importDrafts.splice(Number(b.dataset.removeDraft),1);renderDrafts()});
$('#confirmImportBtn').addEventListener('click',()=>{const current=getCustomTutorials(),urls=new Set([...baseTutorials,...current].map(x=>x.share_url)),added=importDrafts.filter(x=>!x._duplicate&&!urls.has(x.share_url)).map(x=>{const y={...x};delete y._duplicate;return y});if(!added.length){toast('没有可新增的链接');return}localStorage.setItem('todayMakeupCustomTutorials',JSON.stringify([...current,...added]));importDrafts=[];$('#sharePaste').value='';renderDrafts();renderLibrary();toast(`已加入 ${added.length} 条教程`)});
$('#customList').addEventListener('click',e=>{const toggle=e.target.closest('[data-toggle-custom]');if(toggle){const state=getInactiveIds();if(state[toggle.dataset.toggleCustom])delete state[toggle.dataset.toggleCustom];else state[toggle.dataset.toggleCustom]=true;localStorage.setItem('todayMakeupInactiveTutorials',JSON.stringify(state));renderLibrary()}const del=e.target.closest('[data-delete-custom]');if(del&&confirm('确定删除这条个人教程吗？建议先导出备份。')){const next=getCustomTutorials().filter(x=>x.id!==del.dataset.deleteCustom);localStorage.setItem('todayMakeupCustomTutorials',JSON.stringify(next));const state=getInactiveIds();delete state[del.dataset.deleteCustom];localStorage.setItem('todayMakeupInactiveTutorials',JSON.stringify(state));renderLibrary();toast('个人教程已删除')}});
$('#restoreLinksBtn').addEventListener('click',()=>{localStorage.removeItem('todayMakeupInactiveTutorials');renderLibrary();toast('所有失效标记已恢复')});
$('#exportLibraryBtn').addEventListener('click',()=>{const backup={version:1,exported_at:new Date().toISOString(),custom_tutorials:getCustomTutorials(),inactive_ids:getInactiveIds(),preferences:getPreferences()};const blob=new Blob([JSON.stringify(backup,null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='今天化什么妆_个人教程库.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);toast('教程库备份已导出')});
$('#libraryFile').addEventListener('change',async e=>{const file=e.target.files?.[0];if(!file)return;try{const parsed=JSON.parse(await file.text()),incoming=Array.isArray(parsed)?parsed:parsed.custom_tutorials;if(!Array.isArray(incoming))throw new Error('格式不正确');const current=getCustomTutorials(),map=new Map(current.map(x=>[x.share_url,x]));incoming.filter(x=>x?.share_url&&x?.title).forEach(x=>map.set(x.share_url,x));localStorage.setItem('todayMakeupCustomTutorials',JSON.stringify([...map.values()]));if(parsed.inactive_ids)localStorage.setItem('todayMakeupInactiveTutorials',JSON.stringify(parsed.inactive_ids));if(parsed.preferences)localStorage.setItem('todayMakeupTutorialPrefs',JSON.stringify(parsed.preferences));renderLibrary();toast(`已导入 ${incoming.length} 条备份内容`)}catch(err){console.error(err);toast('JSON 文件格式不正确')}finally{e.target.value=''}});

$('#semanticTagBtn').addEventListener('click',async()=>{
  const button=$('#semanticTagBtn'),status=$('#taggingStatus');button.disabled=true;button.classList.add('aiPulse');try{status.textContent='正在加载开源语义模型…';if(!semanticExtractor){const tf=await import(TRANSFORMERS_URL);tf.env.allowLocalModels=false;tf.env.allowRemoteModels=true;tf.env.useBrowserCache=true;tf.env.backends.onnx.wasm.wasmPaths=TRANSFORMERS_WASM_URL;semanticExtractor=await tf.pipeline('feature-extraction',SEMANTIC_MODEL,{dtype:'q8',progress_callback:p=>{if(p.status==='progress'&&p.progress)status.textContent=`正在下载开源模型：${Math.round(p.progress)}%`}})}
    const labels=[{type:'category',value:'妆容',text:'化妆教程，底妆眼妆腮红口红修容遮瑕'},{type:'category',value:'发型',text:'发型教程，刘海卷发马尾盘发头发造型'},{type:'category',value:'穿搭',text:'服装穿搭，基础款通勤搭配OOTD'},{type:'category',value:'色彩',text:'个人色彩，衣服配色颜色搭配'},{type:'scene',value:'通勤',text:'上班通勤日常得体造型'},{type:'scene',value:'约会',text:'温柔精致约会妆容穿搭'},{type:'scene',value:'拍照',text:'拍照上镜毕业照氛围感造型'},{type:'scene',value:'出游',text:'旅行出游春夏清爽搭配'},{type:'goal',value:'显脸小',text:'修饰脸型瘦脸显脸小柔化轮廓'},{type:'goal',value:'提升高级感',text:'贵气高级老钱风高智感'},{type:'goal',value:'清透轻盈',text:'清透淡妆低饱和清爽自然'},{type:'goal',value:'提升配色协调度',text:'穿搭色彩协调配色公式'}],texts=[...importDrafts.map(x=>x.raw_share_text||x.title),...labels.map(x=>x.text)];status.textContent='正在设备本地补全标签…';const output=await semanticExtractor(texts,{pooling:'mean',normalize:true}),dim=output.dims.at(-1),data=output.data,n=importDrafts.length;for(let i=0;i<n;i++){const scored=labels.map((label,k)=>{let sim=0;for(let j=0;j<dim;j++)sim+=data[i*dim+j]*data[(n+k)*dim+j];return{...label,sim}});const bestCategory=scored.filter(x=>x.type==='category').sort((a,b)=>b.sim-a.sim)[0],bestScene=scored.filter(x=>x.type==='scene').sort((a,b)=>b.sim-a.sim)[0],bestGoals=scored.filter(x=>x.type==='goal').sort((a,b)=>b.sim-a.sim).slice(0,2);if(bestCategory?.sim>.2)importDrafts[i].categories=uniq([...importDrafts[i].categories,bestCategory.value]);if(bestScene?.sim>.24)importDrafts[i].scenes=uniq([...importDrafts[i].scenes,bestScene.value]);importDrafts[i].goals=uniq([...importDrafts[i].goals,...bestGoals.filter(x=>x.sim>.25).map(x=>x.value)])}renderDrafts();status.textContent='已完成：关键词规则＋开源语义标签补全';toast('语义标签补全完成')
  }catch(err){console.error(err);status.textContent='语义模型暂时不可用，已保留关键词自动标签';toast('已保留关键词标签')}finally{button.disabled=false;button.classList.remove('aiPulse')}
});

ensureTutorials();
if(['127.0.0.1','localhost'].includes(location.hostname))$('#manageLibraryBtn').hidden=false;
