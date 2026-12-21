const $ = selector => document.querySelector(selector)
const compare = $('#compare')
const wipe = $('#wipe')
const slider = $('#wipe input')
function syncScene(){
  const scene = document.querySelector('input[name=scene]:checked').id
  const panels = document.querySelectorAll('.scene.'+scene+' img')
  $('#baseline').src=panels[1].src
  $('#ours').src=panels[2].src
  slider.value=50
  updateDivider()
}
function updateDivider(){
  $('.images').style.setProperty('--cut',slider.value+'%')
  slider.setAttribute('aria-valuetext',slider.value+'% Event only, '+(100-slider.value)+'% PRED')
}
compare.hidden=false
compare.onclick=()=>{
  const active=$('#examples').classList.toggle('comparing')
  compare.setAttribute('aria-pressed',active)
  $('#compare span').textContent=active?'Show all views':'Compare masks'
  if(active) syncScene()
  wipe.hidden=!active
}
slider.oninput=updateDivider
document.querySelectorAll('input[name=scene]').forEach(r=>r.onchange=syncScene)
const modal=$('dialog')
if(modal.showModal){
  document.querySelectorAll('.panels a,details a').forEach(link=>link.onclick=e=>{
    if(e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return
    e.preventDefault()
    const img=link.querySelector('img')
    $('dialog img').src=img.src
    $('dialog img').alt=img.alt
    $('dialog p').textContent=img.alt
    modal.showModal()
  })
  modal.onclick=e=>{if(e.target===modal) modal.close()}
}
$('#copy').hidden=false
$('#copy').onclick=async()=>{
  try{
    await navigator.clipboard.writeText($('#bib').textContent)
    $('#status').textContent='Citation copied.'
  }catch{
    const selection=window.getSelection()
    selection.selectAllChildren($('#bib'))
    $('#status').textContent='Citation selected. Use your device’s Copy command.'
  }
}


const video = $('#demo video')
const chapters = $('#chapters')
const clips = window.recordings
const picker = $('#clip')
let selected = 0
function highlightClip(){
  const item=clips[selected]
  for(const button of chapters.children){
    button.setAttribute('aria-pressed', String(button.textContent===item.group))
  }
  picker.selectedIndex=selected
  $('#count').textContent=String(selected+1).padStart(2,'0')+' / '+clips.length
  $('#guide').textContent=item.guide
}
function selectClip(index){
  selected=(index+clips.length)%clips.length
  const item=clips[selected]
  video.poster=item.poster
  video.src=item.file
  highlightClip()
  video.play().catch(()=>{})
}
for(const group of new Set(clips.map(item=>item.group))){
  const button=document.createElement('button')
  button.textContent=group
  button.onclick=()=>selectClip(clips.findIndex(c=>c.group===group))
  chapters.append(button)
  const list=document.createElement('optgroup')
  list.label=group
  clips.forEach((item,i)=>{
    if(item.group===group) list.append(new Option(item.name,i))
  })
  picker.append(list)
}
picker.onchange=()=>selectClip(Number(picker.value))
$('#prev').onclick=()=>selectClip(selected-1)
$('#next').onclick=()=>selectClip(selected+1)
highlightClip()
video.onended=()=>{if(selected+1<clips.length)selectClip(selected+1)}
let resume=!navigator.connection?.saveData&&!matchMedia('(prefers-reduced-motion: reduce)').matches
let onscreen=false
function syncVideo(){
  if(document.hidden||!onscreen){
    if(!video.paused&&!video.ended){resume=true;video.pause()}
  }else if(resume){
    resume=false
    video.play().catch(()=>{})
  }
}
new IntersectionObserver(([entry])=>{
  onscreen=entry.isIntersecting && entry.intersectionRatio>=.2
  syncVideo()
},{threshold:[0,.2]}).observe(video)
document.addEventListener('visibilitychange',syncVideo)
video.addEventListener('error',()=>{
  $('#guide').textContent='This clip could not load. Select another scene or try again.'
})
$('.actions a[href="#demo"]').addEventListener('click',()=>{
  resume=true
  if(onscreen) syncVideo()
})
