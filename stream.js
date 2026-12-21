// A sampled display of occupied sensor locations, with time along the depth axis.
// Data come from successive 12.5 ms half-slabs in a single recorded H2 turn.
;(() => {
  const canvas = document.querySelector('#events')
  const hero = document.querySelector('.mast')
  const player = document.querySelector('.sensor')
  const pause = document.querySelector('#pause')
  const view = document.querySelector('#view')
  const seek = document.querySelector('#scrub')
  const toggle = document.querySelector('#guideToggle')
  let showMask=true
  toggle.onclick=()=>{
    showMask=!showMask
    toggle.setAttribute('aria-pressed',String(showMask))
    wake()
  }
  const time = document.querySelector('#elapsed')
  const ctx = canvas.getContext('2d')
  if (!ctx || !window.eventBins) return
  const bins = window.eventBins.map(raw => Uint8Array.from(atob(raw), c => c.charCodeAt(0)))
  window.eventBins = null
  const count = bins.length / 2
  const history = 20
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  let paused = reduced.matches, visible = false, flat = false
  let cursor = 121, last = 0, frame = 0, pitch = .24, yaw = .56, targetX = 0, targetY = 0
  let width, height, bitmap, pixels, moving = false
  const shade = document.createElement('canvas')
  const glow = shade.getContext('2d')
  function resize() {
    const box = canvas.getBoundingClientRect()
    width = canvas.width = Math.min(1440, Math.max(820, Math.round(box.width * Math.min(2,devicePixelRatio))))
    height = canvas.height = Math.round(width * box.height / Math.max(1,box.width))
    if(!width || !height) return
    bitmap = ctx.createImageData(width,height)
    pixels = bitmap.data
    shade.width = Math.round(width/5)
    shade.height = Math.round(height/5)
    wake()
  }
  function draw() {
    if(!bitmap) return
    pixels.fill(0)
    const sy = Math.sin(yaw), cy = Math.cos(yaw)
    const sp = Math.sin(pitch), cp = Math.cos(pitch)
    const scale = Math.min(width/2.4,height/Math.max(1.72,1.15*cp+2.23*Math.abs(sp)*(.85*cy+.71*Math.abs(sy))))
    const extent = Math.min(1, Math.abs(sy)*2.9)
    const periods = flat ? 4 : history
    const newest = Math.floor(cursor)
    const frac = cursor - newest
    // Orthographic projection of (sensor x, sensor y, time). The newest events
    // appear on the right. Fade at both ends to avoid hard cuts between bins.
    for(let n=periods-1;n>=0;n--) {
      const age = (n+frac)/periods
      const depth = (.43-age)*1.48
      const offsetX = width*.5 + scale*(sy*depth+.05*extent)
      const offsetY = height*.50 + scale*depth*cy*sp
      const alpha = flat ? .61 : (.43 * Math.pow(1-age,1.6) + .8 * Math.exp(-age*15)) * Math.min(1,(n+frac)*1.6)
      const bin = newest-n
      for(let pol=0;pol<2;pol++){
        const points=bins[2*bin+pol]
        const r=(pol ? 43 : 255)*alpha, g=(pol ? 225 : 88)*alpha, b=(pol ? 255 : 60)*alpha
        for(let j=0;j<points.length;j+=2) {
          const x=(points[j]/255-.5)*1.42
          const y=(points[j+1]/239-.5)*1.065
          const xx=(offsetX+scale*x*cy)|0
          const yy=(offsetY+scale*(cp*y-sp*sy*x))|0
          if(xx<1 || yy<1 || xx>=width-2 || yy>=height-2) continue
          const i=(yy*width+xx)*4
          pixels[i]+=r; pixels[i+1]+=g; pixels[i+2]+=b; pixels[i+3]=255
          if(width>980 ? (flat || n<4 || j%6===0) : (flat || n<2)){
            pixels[i+4]+=r*.76; pixels[i+5]+=g*.76; pixels[i+6]+=b*.76; pixels[i+7]=255
            const k=i+width*4
            pixels[k]+=r*.74; pixels[k+1]+=g*.74; pixels[k+2]+=b*.74; pixels[k+3]=255
            pixels[k+4]+=r*.55; pixels[k+5]+=g*.55; pixels[k+6]+=b*.55; pixels[k+7]=255
          }
        }
      }
    }
    ctx.putImageData(bitmap,0,0)
    glow.clearRect(0,0,shade.width,shade.height)
    glow.drawImage(canvas,0,0,shade.width,shade.height)
    ctx.save()
    ctx.globalCompositeOperation='lighter'
    ctx.globalAlpha=.32
    ctx.drawImage(shade,0,0,width,height)
    ctx.restore()
    // Use the same camera transform as the points. The five outlines delimit
    // successive 50 ms intervals, from oldest to newest.
    function project(x,y,age){
      const px=(x/320-.5)*1.42
      const py=(y/240-.5)*1.065
      const z=(.43-age)*1.48
      return [width*.5+scale*(sy*z+.05*extent+px*cy),
              height*.5+scale*(z*cy*sp+cp*py-sp*sy*px)]
    }
    function path(list,age,close=false){
      ctx.beginPath()
      for (const [x,y] of list) ctx.lineTo(...project(x,y,age))
      if(close)ctx.closePath()
    }
    ctx.save()
    ctx.lineJoin='round'
    const unit=width/1000
    const layers=flat?1:5
    for(let j=layers-1;j>=0;j--){
      const age=j/layers
      path([[0,0],[320,0],[320,240],[0,240]],age,true)
      ctx.strokeStyle=j===0?'#a2ecf286':'rgba(159,222,240,'+(.33-j*.05)+')'
      ctx.lineWidth=(j===0?1.35:1)*unit
      ctx.stroke()
      for(const x of [0,320])for(const y of [0,240]){
        path([[x+(x?-8:8),y],[x,y],[x,y+(y?-8:8)]],age)
        ctx.strokeStyle=j===0?'#dafaf7d9':'#b7eaf866'
        ctx.lineWidth=1.9*unit
        ctx.stroke()
      }
    }
    // Frame k ends at (k + 1) * 25 ms. The first guide is for k=9800,
    // or the end of bin 1. Use only a completed mask, updated every four bins.
    const guide=window.maskGuides?.[Math.floor((newest-1)/4)]
    if(guide && showMask){
      const [l,t,r,b]=guide.box
      const age=flat?0:.065
      const x1=l-5,x2=r+6,y1=t-5,y2=b+6
      const length=Math.min(10,(x2-x1)*.35)
      path(guide.path,age,true)
      ctx.fillStyle='#ffd38722'
      ctx.fill()
      ctx.strokeStyle='#ffda91'
      ctx.lineWidth=1.8*unit
      ctx.stroke()
      ctx.strokeStyle='#ffe8bb'
      ctx.lineWidth=3.3*unit
      ctx.shadowBlur=6*unit
      ctx.shadowColor='#ffad46'
      for(const x of [x1,x2])for(const y of [y1,y2]){
        path([[x+(x===x1?length:-length),y],[x,y],[x,y+(y===y1?length:-length)]],age)
        ctx.stroke()
      }
      const [ax,ay]=project((x1+x2)/2,y2,age)
      const dir=ax>width*.63?-1:1
      const tx=ax+dir*44*unit,ty=ay+Math.min(42*unit,(height-ay)*.55)
      ctx.beginPath()
      ctx.moveTo(ax,ay)
      ctx.lineTo(tx,ty)
      ctx.lineTo(tx+dir*14*unit,ty)
      ctx.strokeStyle='#ffe8bb'
      ctx.lineWidth=1.5*unit
      ctx.stroke()
      ctx.shadowBlur=0
      ctx.textAlign=dir===1?'left':'right'
      ctx.textBaseline='middle'
      ctx.fillStyle='#ffe8bb'
      ctx.font='600 '+Math.round(unit*(width<940?24:17))+'px Consolas,monospace'
      ctx.fillText('PRED',tx+dir*21*unit,ty)
    }
    ctx.restore()
    const t=(cursor-history)/(count-history)
    seek.value=Math.round(1000*t)
    time.textContent=((cursor-history)*.0125).toFixed(2)+' s'
    seek.style.setProperty('--progress',(100*t)+'%')
    seek.setAttribute('aria-valuetext',time.textContent)
  }
  function tick(now) {
    frame=0
    if(!visible||document.hidden)return
    if(last && now-last<1000/40){wake();return}
    const dt=last ? Math.min(125,now-last) : 0
    last=now
    if(!paused) cursor=history+(cursor-history+dt*.02)%(count-history)
    const auto = paused||reduced.matches||moving ? 0 : .12*Math.sin(now*.00061)
    const goalYaw=flat ? 0 : .52+targetX*.57+auto
    const goalPitch=flat ? 0 : .20+targetY*.32
    const weight=reduced.matches ? 1 : 1-Math.exp(-Math.max(dt,16)/110)
    yaw+=(goalYaw-yaw)*weight
    pitch+=(goalPitch-pitch)*weight
    draw()
    if(!paused||Math.abs(goalYaw-yaw)+Math.abs(goalPitch-pitch)>.001)wake()
    else last=0
  }
  function wake(){
    if(visible&&!document.hidden&&!frame)frame=requestAnimationFrame(tick)
  }
  function state(){
    pause.setAttribute('aria-label',paused?'Play event stream':'Pause event stream')
    pause.title=pause.getAttribute('aria-label')
    pause.classList.toggle('stopped',paused)
    view.textContent=flat?'3D view':'Front view'
    last=0
    wake()
  }
  function track(e){
    if(flat || e.target.closest('button,input,a')) return
    const rect=canvas.getBoundingClientRect()
    targetX=Math.max(-1,Math.min(1,(e.clientX-rect.left)/rect.width*2-1))
    targetY=Math.max(-1,Math.min(1,(e.clientY-rect.top)/rect.height*2-1))
    moving=true
    wake()
  }
  function reset(){moving=false;targetX=targetY=0;wake()}
  hero.addEventListener('pointermove',track,{passive:true})
  hero.addEventListener('pointerleave',reset)
  canvas.addEventListener('pointerdown',track)
  canvas.onpointercancel=reset
  pause.onclick=()=>{paused=!paused;state()}
  view.onclick=()=>{flat=!flat;reset();state()}
  seek.oninput=()=>{cursor=history+Number(seek.value)/1000*(count-history-.001);state()}
  reduced.onchange=()=>{paused=reduced.matches;state()}
  document.addEventListener('visibilitychange',state)
  new IntersectionObserver(entries=>{
    visible=entries[0].isIntersecting
    state()
  }).observe(player)
  new ResizeObserver(resize).observe(canvas)
  resize()
  state()
  player.classList.add('ready')
})()
