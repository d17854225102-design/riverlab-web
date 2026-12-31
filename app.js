'use strict'
const {analyze, ranks, suits, deck, card, names} = Poker
const $ = id => document.getElementById(id)
const icons = {
  chart:'M4 20V11h3v9z M11 20V4h3v16z M18 20V8h3v12z',
  grid:'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
  stack:'M2 7l10-5 10 5-10 5z M2 12l10 5 10-5 M2 17l10 5 10-5',
  help:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0 M9 9a3 3 0 1 1 5 2c-1 1-2 1-2 3 M12 17v.2',
  info:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0 M12 11v6 M12 7v.2',
  reset:'M3 4v6h6 M3.5 10A9 9 0 1 1 5 18',
  shuffle:'M3 6h2c6 0 7 12 13 12h3m-3-3 3 3-3 3 M3 18h2q3 0 5-4 M14 9q2-3 4-3h3m-3-3 3 3-3 3',
  pen:'M4 16 17 3q1-1 2 0l2 2q1 1 0 2L8 20l-5 1z M15 5l4 4',
  sliders:'M3 7h3m5 0h10M3 17h10m5 0h3 M11 7a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0 M18 17a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0',
  down:'M6 9l6 6 6-6',
  pie:'M10 3a9 9 0 1 0 11 11H10z M14 2v8h8a9 9 0 0 0-8-8Z',
  bulb:'M9 18c0-3-4-4-4-9a7 7 0 0 1 14 0c0 5-4 6-4 9z M10 22h4 M12 18v-6l-2-2m2 2 2-2',
  back:'M3 10h13a5 5 0 0 1 0 10h-3 M9 4l-6 6 6 6',
  arrow:'M4 12h16m-6-6 6 6-6 6',
  cards:'M8 5h12v16H8z M5 18l-3-13 11-3',
}
const icon = name => '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="'+icons[name]+'"/></svg>'
document.querySelectorAll('[data-icon]').forEach(el => el.outerHTML = icon(el.dataset.icon))

// Layered, striped chips on the felt.
function stack(x, y, count, color, dark, angle) {
  let html = ''
  for (let n=0;n<count;n++) {
    const top = n===count-1
    html += '<g transform="translate('+x+' '+(y-n*5)+') scale(1 .64) rotate('+(angle+n*9)+')">' +
      '<circle r="32" fill="'+dark+'" stroke="#0005"/><circle r="29" fill="none" stroke="#fff9" stroke-width="6" stroke-dasharray="9 13.78"/>' +
      (top ? '<circle r="31.5" fill="'+color+'" stroke="#fffa" stroke-width=".6"/><circle r="27" fill="none" stroke="#f6f5dc" stroke-width="9" stroke-dasharray="8 13.206"/><circle r="21" fill="none" stroke="#15222c" opacity=".6"/><circle r="18" fill="none" stroke="#fffc" stroke-dasharray="2.35 2.36"/><path fill="#fffa" d="M0-12Q-17 2-8 6Q-4 8-1 5L-4 11H4L1 5Q4 8 8 6Q17 2 0-12Z"/>' : '')+'</g>'
  }
  return html
}
$('chips').innerHTML = '<svg viewBox="0 0 170 130" fill="none">'+
  stack(94,76,11,'#283b51','#101b28',13)+stack(48,94,8,'#dc5052','#892832',7)+
  stack(128,98,5,'#229c87','#126558',2)+stack(89,108,2,'#e1a344','#ac692b',8)+'</svg>'

const stages = {0:'翻牌前',3:'翻牌圈',4:'转牌圈',5:'河牌圈'}
const pct = n => n > 0 && n < .0005 ? '<0.1%' : n < 1 && n >= .9995 ? '>99.9%' : (100*n).toFixed(1)+'%'
const symbol = c => ranks[c%13].replace('T','10') + suits[c/13|0]
const red = c => [1,3].includes(c/13|0) ? 'red' : ''
const cards = s => s ? s.split(' ').map(card) : []
const setup = (hero,board,pot,call,position='BTN',opponents=1,villain='') => ({
  hero:cards(hero), board:cards(board), villain:cards(villain), opponents, pot, call, position
})
const examples = [
  ['同花听牌与卡顺','哪些牌能同时补成顺子和同花？',setup('A♠ K♠','Q♠ J♦ 7♠',30,10)],
  ['口袋 A 对口袋 K','翻牌前领先多少？试着发出一张 K。',setup('A♥ A♣','',20,8,'CO',1,'K♣ K♦')],
  ['小对子进多人池','面对三名对手，位置如何影响打法？',setup('6♣ 6♥','',10,3,'MP',3)],
  ['顶对顶踢脚','转牌出现第三张红桃，还能跟注吗？',setup('A♣ Q♠','Q♥ 9♥ 4♣ 2♥',45,16,'BB',2)],
  ['两头顺听牌','只剩一张河牌，跟注价格合适吗？',setup('9♥ 8♦','7♠ 6♦ K♣ 2♥',36,18,'BTN',1,'A♠ K♦')],
  ['暗三条对超对','击中暗三条后，怎样从超对获取价值？',setup('8♥ 8♣','K♠ 8♠ 3♦',24,8,'CO',1,'A♦ A♥')],
  ['河牌抓诈唬','两对遇到四张同花的牌面，跟注需要多少权益？',setup('K♥ Q♥','K♠ Q♠ 6♠ 9♦ 3♠',80,52,'SB')],
  ['公共牌平分底池','人人都用公共牌时，平局率和权益有何区别？',setup('2♥ 2♣','A♦ K♦ Q♦ J♦ T♦',60,0,'BTN',2)]
]
let state, result
function face(c) {
  if (c == null) return '<span class="add">+</span>'
  return '<b>'+ranks[c%13].replace('T','10')+'</b><small>'+suits[c/13|0]+'</small><em>'+suits[c/13|0]+'</em>'
}
function showSlots(key, length, values) {
  $(key).innerHTML = Array.from({length}, (_,i) => {
    const c = values[i]
    return '<button class="playing '+(c==null?'empty':red(c))+'" aria-label="'+
      (key==='hero'?'手牌':'公共牌')+(i+1)+' '+(c==null?'选牌':symbol(c))+'">'+face(c)+'</button>'
  }).join('')
  Array.from($(key).children).forEach((el,i) => el.onclick = () => openPicker(key,i))
}

function refresh() {
  showSlots('board',5,state.board)
  showSlots('hero',2,state.hero)
  $('street').textContent = stages[state.board.length]
  $('undo').hidden = !state.board.length
  $('villain').innerHTML = icon('cards') + (state.villain.length ? '对手 1　'+state.villain.map(symbol).join(' ') : '指定对手手牌') + icon('arrow')
  $('players').textContent = state.opponents + ' 人'
  $('minus').disabled = state.opponents===1
  $('plus').disabled = state.opponents===8
  result = analyze(state)
  const {win,tie,loss,equity,total,exact,dist,boards} = result
  $('method').innerHTML = (exact?'精确枚举':'模拟估算') + icon('info')
  $('equity').textContent = pct(equity)
  document.querySelector('.donut').style.background =
    'conic-gradient(var(--mint) '+100*win+'%,var(--gold) 0 '+100*(win+tie)+'%,var(--coral) 0)'
  $('legend').innerHTML = ['独赢','平局','落败'].map((name,i) =>
    '<div><span>'+name+'</span><b>'+pct([win,tie,loss][i])+'</b></div>').join('')
  $('calculation').textContent = (state.villain.length ? '指定 1 人'+(state.opponents>1?' + 随机 '+(state.opponents-1)+' 人':'') :
    state.opponents+' 名随机对手') + '　·　' + (exact?'枚举 ':'模拟 ') + total.toLocaleString('en-US') + (exact?' 种组合':' 次')
  $('distInfo').textContent = boards===1?'河牌已确定':state.board.length?'枚举 '+boards.toLocaleString('en-US')+' 种发牌结果':'模拟 40,000 次'
  $('bars').innerHTML = names.map((name,i)=>'<div><span>'+name+'</span><div class="track"><div style="width:'+100*dist[i]+'%"></div></div><b>'+pct(dist[i])+'</b></div>').reverse().join('')
  advice()
}
function advice() {
  if (!$('pot').validity.valid || !$('call').validity.valid) {
    $('advice').textContent = '请输入有效金额。底池须大于 0，跟注额不能为负，两者上限均为 1,000,000 BB。'
    return
  }
  state.position = $('position').value
  state.pot = $('pot').valueAsNumber
  state.call = $('call').valueAsNumber
  const {title,threshold,detail,tip} = advise(state,result,state.pot,state.call)
  const ev = result.equity*(state.call+state.pot)-state.call
  $('advice').innerHTML = '<h3 class="'+(ev<0?'warning':'')+'">'+title+'</h3><p>'+detail+'</p><p>'+tip+'</p>'+
    '<div class="odds"><div>跟注门槛<strong>'+(state.call?pct(threshold):'无需跟注')+'</strong></div><div>跟注后直接摊牌 EV<strong class="'+(ev<0?'negative':'positive')+'">'+
    (state.call?(ev>=0?'+':'')+ev.toFixed(2)+' BB':'—')+'</strong></div></div>'
}
function load(data) {
  state = JSON.parse(JSON.stringify(data))
  for (const id of ['position','pot','call']) $(id).value = state[id]
  refresh()
  if (location.hash!=='#table') location.hash = 'table'
}
$('reset').onclick = () => load(examples[0][2])
$('minus').onclick = () => {state.opponents--;refresh()}
$('plus').onclick = () => {state.opponents++;refresh()}
for (const id of ['pot','call','position']) $(id).oninput = advice
$('random').onclick = () => {
  const pool = deck.slice()
  for (const key of ['board','hero','villain'])
    state[key] = state[key].map(() => pool.splice(Math.floor(Math.random()*pool.length),1)[0])
  refresh()
}
$('undo').onclick = () => {state.board.length = state.board.length===3?0:state.board.length-1;refresh()}
for (const id of ['help','method','potHelp']) $(id).onclick = () => $('guide').showModal()
document.querySelectorAll('.close').forEach(el => el.onclick = () => el.closest('dialog').close())
$('edit').onclick = () => openPicker('hero',0)
$('villain').onclick = () => openPicker('villain',0)

let draft, active
const groups = {hero:['我的手牌',2],board:['公共牌',5],villain:['对手 1',2]}
function openPicker(key,index) {
  draft = Object.fromEntries(Object.keys(groups).map(k=>[k,state[k].slice()]))
  active = [key,Math.min(index,draft[key].length)]
  drawPicker()
  $('picker').showModal()
}
function drawPicker() {
  const [key,index] = active
  const used = Object.values(draft).flat()
  $('slots').replaceChildren()
  for (const [k,[label,n]] of Object.entries(groups)) {
    const block = document.createElement('div')
    block.innerHTML = '<span>'+label+'</span>'
    for (let i=0; i<n; i++) {
      const c = draft[k][i]
      const el = document.createElement('button')
      el.className = (k===key && i===index?'current ':'')+red(c)
      el.textContent = c==null?'+':symbol(c)
      el.ariaLabel = label+(i+1)+' '+el.textContent
      el.onclick = () => {active = [k,Math.min(i,draft[k].length)];drawPicker()}
      block.append(el)
    }
    $('slots').append(block)
  }
  const valid = [0,3,4,5].includes(draft.board.length) && draft.villain.length!==1
  $('apply').disabled = !valid
  $('clear').textContent = key==='villain'?'改为随机对手':'清空公共牌'
  $('pickTip').textContent = ![0,3,4,5].includes(draft.board.length)?'翻牌需要 3 张公共牌，请补齐或清空。':
    draft.villain.length===1?'请补齐两张对手手牌，或改为随机对手。':'先选上方牌位，再点下方的牌。灰色牌已被占用。'
  $('deck').replaceChildren()
  for (let s=0; s<4; s++) for (let r=12;r>=0;r--) {
    const c = s*13 + r
    const btn = document.createElement('button')
    btn.className = red(c)
    btn.innerHTML = ranks[r].replace('T','10')+'<span>'+suits[s]+'</span>'
    btn.disabled = used.includes(c)
    btn.onclick = () => {
      draft[key][index] = c
      if (index+1 < groups[key][1]) active = [key,index+1]
      else if (key==='hero') active = ['board',0]
      drawPicker()
    }
    $('deck').append(btn)
  }
}
$('clear').onclick = () => {
  const k = active[0]==='villain'?'villain':'board'
  draft[k] = []
  active = [k,0]
  drawPicker()
}
$('apply').onclick = () => {
  Object.assign(state,draft)
  $('picker').close()
  refresh()
}

examples.forEach(([title,text,data]) => {
  const btn = document.createElement('button')
  const mini = arr => arr.map(c=>'<b class="'+red(c)+'">'+symbol(c)+'</b>').join('')
  btn.className = 'panel'
  btn.innerHTML = '<div class="row"><h2>'+title+'</h2>'+icon('arrow')+'</div><div class="mini">'+mini(data.hero)+
    (data.board.length?'<span>·</span>'+mini(data.board):'<span>翻牌前</span>')+'</div><p>'+text+'</p>'
  btn.onclick = () => load(data)
  $('examples').append(btn)
})
const levels = ['#283444','#244551','#205b60','#186f68','#148572','#60e2ba']
$('scale').innerHTML = ['<40','40–45','45–50','50–55','55–60','≥60'].map((s,i)=>'<span style="--shade:'+levels[i]+'">'+s+'%</span>').join('')
let matrixCells = []
function matrix() {
  if (!matrixCells.length) {
    for (let i=12;i>=0;i--) for (let j=12;j>=0;j--) {
      const hero = [Math.max(i,j),Math.min(i,j)+(i>j?0:13)]
      const btn = document.createElement('button')
      const name = ranks[hero[0]]+ranks[hero[1]%13]+(i===j?'':i>j?'s':'o')
      btn.innerHTML = name+'<small>…</small>'
      btn.onclick = () => load({...setup('','',2.5,1,'BTN'),hero})
      $('grid').append(btn)
      matrixCells.push({btn,hero})
    }
  }
  while (matrixCells.length && !$('matrix').hidden) {
    const {btn,hero} = matrixCells.shift()
    const e = analyze({hero,board:[],opponents:1,samples:12000}).equity
    btn.style.background = levels[[.4,.45,.5,.55,.6].filter(x=>e>=x).length]
    if (e>=.6) btn.style.color = '#06241e'
    btn.lastChild.textContent = (e*100).toFixed(0)+'%'
    if (matrixCells.length%5===0) break
  }
  if (matrixCells.length && !$('matrix').hidden) requestAnimationFrame(matrix)
}
function route() {
  const section = ['#cases','#matrix','#table'].includes(location.hash)?location.hash:'#live'
  document.querySelectorAll('main>section').forEach(el => el.hidden = '#'+el.id!==section)
  document.querySelectorAll('nav a').forEach(el => el.classList.toggle('selected',el.hash===section))
  if (section==='#matrix' && (!$('grid').childElementCount || matrixCells.length)) matrix()
  window.scrollTo(0,0)
}
window.onhashchange = route
document.querySelectorAll('header a').forEach(a => {
  a.onclick = event => {
    if (a.hash === location.hash) {
      event.preventDefault()
      window.scrollTo(0,0)
    }
  }
})
state = JSON.parse(JSON.stringify(examples[0][2]))
for (const id of ['position','pot','call']) $(id).value=state[id]
refresh()
route()
