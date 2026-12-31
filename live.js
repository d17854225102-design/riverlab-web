'use strict'
;(() => {
  const {Hand,quote,streets,bb} = Game
  const {score,category} = Poker
  let hand, initial, number, timer, last, decision, runouts
  let speed = 1, auto = false
  let config = {count:0,buyin:200,botStack:'random'}
  const amount = n => (n>0?'+':'') + bb(n)
  const view = p => p.i ? p.pos : '你'
  const layout = {
    2:[[50,12]],
    3:[[20,17],[80,17]],
    4:[[12,49],[50,12],[88,49]],
    5:[[12,66],[26,13],[74,13],[88,66]],
    6:[[14,70],[13,23],[50,11],[87,23],[86,70]],
    7:[[15,77],[11,40],[28,11],[72,11],[89,40],[85,77]],
    8:[[17,80],[11,51],[16,19],[50,10],[84,19],[89,51],[83,80]],
    9:[[19,81],[11,54],[12,24],[32,10],[68,10],[88,24],[89,54],[81,81]]
  }
  function fresh() {
    const n = config.count || 2+Math.floor(Math.random()*8)
    initial = Array.from({length:n},(_,i)=>!i || config.botStack==='equal' ? config.buyin :
      config.botStack==='random' ? 40+2*Math.floor(Math.random()*181) : 2*Number(config.botStack))
    number = 1
    deal(initial,Math.floor(Math.random()*n))
  }
  function deal(stacks,button) {
    clearTimeout(timer)
    auto = false
    decision = last = null
    runouts = []
    hand = new Hand(stacks,button)
    render()
  }
  function next() {
    number++
    deal(hand.seats.map((p,i)=>p.stack<2?initial[i]:p.stack),(hand.dealer+1)%hand.seats.length)
  }
  function schedule() {
    clearTimeout(timer)
    if (hand.done || $('live').hidden || document.querySelector('dialog[open]') ||
        (hand.actor?.i===0 && !auto)) return
    timer = setTimeout(()=>{
      if (!hand.actor) hand.advance()
      else if (!hand.actor.i) return play('call')
      else hand.bot()
      render()
    }, (hand.actor ? 680 : 1050)/speed)
  }
  function play(action,to) {
    if (hand.actor?.i!==0) return
    decision = last
    hand.act(action,to)
    hand.log.at(-1).snapshot = decision
    render()
  }
  function cardHTML(c) {
    return '<div class="playing '+(c==null?'unknown':red(c))+'">'+(c==null?'':face(c))+'</div>'
  }
  function seat(p) {
    const [x,y] = p.i?layout[hand.seats.length][p.i-1]:[50,84]
    const active = p===hand.actor
    const reveal = hand.showdown && !p.fold
    const label = p.i?p.pos:'我 · '+p.pos
    const winner = p.prize>0
    let info = p.action
    if (hand.done && !p.fold) info = winner?'赢得 '+p.prize/2:reveal?names[category(p.score)]:''
    if (active) info = p.i?'思考中…':'轮到你'
    const pocket = !p.i ? '<div class="pocket">'+p.hand.map(cardHTML).join('')+'</div>' :
      '<div class="backs">'+p.hand.map(c=>reveal?'<b class="'+red(c)+'">'+symbol(c)+'</b>':'<i></i>').join('')+'</div>'
    return '<div style="left:'+x+'%;top:'+y+'%" class="seat '+[!p.i?'mine':'',active?'acting':'',p.fold?'out':'',winner?'winner':''].join(' ')+'">'+
      pocket+'<div class="seatBox"><div>'+(p.i===hand.dealer?'<b class="dealer">D</b>':'')+label+
      '</div><strong>'+p.stack/2+' <small>BB</small></strong></div><div class="act">'+info+'</div></div>'
  }
  function table() {
    $('handNo').textContent = '第 '+number+' 手　·　'+hand.seats.length+' 人桌'
    $('roundName').textContent = streets[hand.street]+'　·　'+hand.live.length+' 人在局'
    $('seats').innerHTML = hand.seats.map(seat).join('')
    const paid = hand.awards.reduce((s,a)=>s+(a.refund?0:a.value),0)
    $('centerPot').innerHTML = '<i></i>'+(hand.done?'已分配 ':'底池 ')+'<strong>'+bb(hand.done?paid:hand.pot)+'</strong>'
    $('runout').innerHTML = Array.from({length:5},(_,i)=>cardHTML(hand.board[i])).join('')
    $('status').textContent = hand.done ? (hand.showdown?'摊牌结束':'其余玩家已弃牌') :
      hand.actor ? (hand.actor.i?hand.actor.pos+' 行动中':auto?'自动跟注中':'轮到你行动') :
      hand.street<3?'即将发出'+['翻牌','转牌','河牌'][hand.street]:'即将摊牌'
  }
  function controls() {
    const p = hand.seats[0]
    $('auto').hidden = hand.done || p.fold || !p.stack
    $('auto').textContent = auto?'停止自动跟注':'自动跟注至结束'
    $('playTitle').textContent = hand.done ? '本手结算' : '我的操作'
    if (!hand.done && last && !p.fold) {
      $('playTitle').innerHTML += '<span class="quick">权益 '+pct(last.equity)+'　门槛 '+pct(last.threshold)+'</span>'
    }
    if (hand.done) {
      const diff = p.stack-p.start
      const payouts = hand.seats.filter(p=>p.prize).map(p=>view(p)+' 获得 '+bb(p.prize))
      for (const a of hand.awards) if (a.refund) payouts.push(view(a.p)+' 退回 '+bb(a.value))
      $('move').innerHTML = '<div class="row finish"><div>本手净变化 <strong class="'+(diff<0?'negative':'positive')+'">'+amount(diff)+'</strong></div>'+
        '<button class="primary" id="next">下一手 '+icon('arrow')+'</button></div>'+
        '<p>'+payouts.join('　·　')+'</p>'
      $('next').onclick=next
      return
    }
    if (hand.actor!==p || auto) {
      $('move').innerHTML = '<p>'+(p.fold?'你已弃牌，可加速观看剩余牌局。':!p.stack?'你已全下，等待结算。':
        auto?'自动过牌或跟注，可能跟至全下。':hand.actor?'等待 '+hand.actor.pos+' 操作，轮到你时会暂停。':'本轮下注已结束，等待发牌或结算。')+'</p>'
      return
    }
    const {call,min,max,canRaise} = hand.options()
    const bet = hand.bet?'加注至':'下注'
    $('move').innerHTML = '<div class="buttons"><button class="secondary" id="fold" '+(!call?'disabled':'')+'>弃牌</button>'+
      '<button class="primary" id="match">'+(call?(call===p.stack?'全下跟注 ':'跟注 ')+bb(call):'过牌')+'</button>'+
      (canRaise?'<button class="raise" id="raise">'+bet+' '+min/2+'</button>':'')+'</div>'+
      (canRaise?'<div class="size"><input id="slider" aria-label="本轮总投入" type="range" min="'+min+'" max="'+max+'" value="'+min+'">'+
      '<button id="half">半池</button><button id="full">满池</button><button id="all">全下</button></div>':'')
    $('fold').onclick=()=>play('fold')
    $('match').onclick=()=>play('call')
    if (!canRaise) return
    const slider = $('slider')
    const set = x=>{
      slider.value = Math.min(max,Math.max(min,Math.round(x)))
      $('raise').textContent = (Number(slider.value)===max?'全下 ':bet+' ')+slider.value/2+' BB'
    }
    slider.oninput=()=>set(slider.value)
    $('half').onclick=()=>set(hand.bet+(hand.pot+call)/2)
    $('full').onclick=()=>set(hand.bet+hand.pot+call)
    $('all').onclick=()=>set(max)
    $('raise').onclick=()=>play('raise',Number(slider.value))
    set(min)
  }
  function odds() {
    const me = hand.seats[0]
    const frozen = hand.done || me.fold
    const current = frozen ? decision || last : quote(hand)
    if (!current) {
      $('numbers').textContent = '本手无人跟注，未产生决策。'
      $('precision').textContent = ''
      $('review').hidden = true
      $('explain').textContent = '点击下一手继续。'
      return
    }
    if (!frozen) {
      last = current
      if (!me.stack || (!hand.actor && hand.able.length<2)) runouts[hand.street]=current
    }
    const {equity,threshold,call,pot,ev,spr,result,data,side} = current
    const ratio = call?(pot/call).toFixed(2)+' : 1':'无需跟注'
    $('precision').textContent = frozen?stages[data.board.length]+(decision?' · 最后决策':' · 结算前'):result.exact?'精确枚举':'模拟 40,000 次'
    $('numbers').innerHTML = '<div class="metrics"><div>底池权益<strong>'+pct(equity)+'</strong></div>'+
      '<div>跟注门槛<strong>'+(call?pct(threshold):'0%')+'</strong></div></div>'+
      '<div class="gauge"><div style="width:'+100*equity+'%"></div>'+(call?'<i style="left:'+100*threshold+'%"></i>':'')+'</div>'+
      '<div class="stats">'+[['可争夺底池',bb(pot)],['需跟注',bb(call)],['底池赔率',ratio],
        ['跟注 EV',call?(ev>=0?'+':'')+(ev/2).toFixed(2)+' BB':'—'],['跟注后 SPR',spr.toFixed(2)],
        ['在局对手',data.opponents+' 人']].map(([k,v])=>'<div>'+k+'<b>'+v+'</b></div>').join('')+'</div>'+
      '<div class="breakdown">独赢 '+pct(result.win)+'　平局 '+pct(result.tie)+'　落败 '+pct(result.loss)+'</div>'
    $('review').hidden = pot===0
    $('review').onclick=()=>review(current)
    $('readTitle').textContent = hand.done?'摊牌结果':me.fold?'已弃牌':'决策参考'
    if (hand.done && hand.showdown) {
      $('explain').innerHTML = hand.live.map(p=>'<div class="show"><span>'+(p.i?p.pos:'你 · '+p.pos)+'</span>'+
        '<strong>'+p.hand.map(symbol).join(' ')+'</strong><span class="'+(p.prize?'positive':'')+'">'+names[category(p.score)]+'</span></div>').join('')
      return
    }
    const guide = advise(data,{...result,equity},pot,call)
    const turn = hand.actor===me
    const title = frozen?'本手已结束行动': !me.stack?'已全下，等待摊牌':!turn?'观察对手行动':
      !hand.options().canRaise && guide.title.includes('加注') ? '建议跟注':guide.title
    const tip = !turn?'赔率随筹码投入和弃牌更新。':guide.tip
    $('explain').innerHTML = '<h3 class="'+(turn && ev<0?'negative':'positive')+'">'+title+'</h3>'+
      '<p>'+guide.detail+(frozen?'':tip)+'</p><p class="muted">'+
      (side?'权益按可争夺的各池加权，独赢和平局按全桌计算。':'')+
      '仅按可见牌和随机对手估算，假设跟注后直接摊牌。</p>'
  }
  function review(snapshot) {
    load({...snapshot.data,pot:snapshot.pot/2,call:snapshot.call/2})
  }
  function history() {
    $('events').innerHTML = streets.slice(0,hand.street+1).map((s,i)=>{
      const cards = i===1 ? hand.board.slice(0,3) : i?hand.board.slice(i+1,i+2):[]
      return '<div><strong>'+s+'　'+cards.map(symbol).join(' ')+'</strong>'+
        hand.log.filter(a=>a.street===i).map(a=>'<div class="row"><span>'+a.text+'</span><span>池 '+a.pot/2+'</span></div>'+
          (a.snapshot?'<button data-hand="'+hand.log.indexOf(a)+'">权益 '+pct(a.snapshot.equity)+' · 门槛 '+pct(a.snapshot.threshold)+' '+icon('arrow')+'</button>':'')).join('')+
        (runouts[i]?'<button data-round="'+i+'">全下后权益 '+pct(runouts[i].equity)+' '+icon('arrow')+'</button>':'')+'</div>'
    }).join('')
    $('events').querySelectorAll('button').forEach(b=>b.onclick=()=>review(
      b.hasAttribute('data-round')?runouts[b.dataset.round]:hand.log[b.dataset.hand].snapshot))
  }
  function render() {
    table()
    odds()
    controls()
    history()
    schedule()
  }
  $('settings').onclick = ()=>{
    $('count').value=config.count
    $('buyin').value=config.buyin/2
    $('botStack').value=config.botStack
    $('setupLive').showModal()
    clearTimeout(timer)
  }
  $('config').onsubmit = e=>{
    e.preventDefault()
    config={count:Number($('count').value),buyin:$('buyin').valueAsNumber*2,botStack:$('botStack').value}
    $('setupLive').close()
    fresh()
  }
  $('newDeal').onclick=fresh
  $('speed').onclick=()=>{
    speed = speed===1?2:speed===2?5:1
    $('speed').textContent='速度 '+speed+'×'
    schedule()
  }
  $('auto').onclick=()=>{auto=!auto;controls();schedule()}
  $('help').addEventListener('click',()=>clearTimeout(timer))
  for (const id of ['guide','setupLive']) $(id).addEventListener('close',schedule)
  window.addEventListener('hashchange',schedule)
  fresh()
})()
