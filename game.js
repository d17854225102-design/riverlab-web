// All chip amounts are integers. One chip = half a big blind.
(function(root) {
  'use strict'
  const {deck,score,analyze} = typeof module !== 'undefined' ? require('./poker.js') : root.Poker
  const streets = ['翻牌前','翻牌圈','转牌圈','河牌圈']
  const positions = ['BTN','SB','BB','UTG','UTG+1','MP','LJ','HJ','CO']
  const bb = x => (x / 2) + ' BB'
  const sum = list => list.reduce((a,b) => a+b,0)
  function shuffled(random) {
    const cards = deck.slice()
    for (let i=51;i>0;i--) {
      const j = Math.floor(random()*(i+1))
      ;[cards[i],cards[j]] = [cards[j],cards[i]]
    }
    return cards
  }

  // Divide contributions at each distinct cap. A player who folded still
  // contributes but is never eligible. A single contributor gets a refund.
  function layers(players) {
    let low = 0
    return [...new Set(players.map(p=>p.total))].filter(Boolean).sort((a,b)=>a-b).map(high=>{
      const contributors = players.filter(p=>p.total>=high)
      const amount = (high-low)*contributors.length
      low = high
      return {amount,high,contributors,eligible:contributors.filter(p=>!p.fold)}
    })
  }

  class Hand {
    constructor(stacks, dealer, random=Math.random) {
      const n = stacks.length
      if (n<2 || n>9 || stacks.some(s=>!Number.isInteger(s)||s<2) ||
          !Number.isInteger(dealer) || dealer<0 || dealer>=n) throw Error('无效的牌桌设置')
      this.dealer = dealer
      this.random = random
      this.cards = shuffled(random)
      this.board = []
      this.street = 0
      this.bet = this.lastRaise = 2
      this.log = []
      this.awards = []
      this.done = false
      this.seats = stacks.map((stack,i)=>{
        const d = (i+n-dealer)%n
        const pos = n===2 ? (d?'BB':'BTN/SB') : positions[d<=3?d:9-n+d]
        return {i,pos,name:i?pos:'我',start:stack,stack,hand:[],total:0,bet:0,fold:false,
          acted:null,action:'',prize:0}
      })
      for (let j=0;j<n*2;j++) this.seats[(dealer+1+j)%n].hand.push(this.cards.pop())
      const sb = (dealer+(n===2?0:1))%n, big = (sb+1)%n
      this.pay(this.seats[sb],1,'小盲')
      this.pay(this.seats[big],2,'大盲')
      this.findNext(big)
    }
    get pot() {return sum(this.seats.map(p=>p.total))}
    get live() {return this.seats.filter(p=>!p.fold)}
    get able() {return this.live.filter(p=>p.stack>0)}
    pay(p,amount,action) {
      p.stack -= amount
      p.total += amount
      p.bet += amount
      p.action = (action==='加注'?'加注至 '+p.bet/2:action+(amount?' '+amount/2:''))+(p.stack?'':' · 全下')
      this.log.push({street:this.street,text:p.name+'　'+p.action, pot:this.pot})
    }
    findNext(after) {
      this.actor = null
      if (this.live.length===1) return this.settle()
      const canBet = this.able.length>1
      for (let j=1;j<=this.seats.length;j++) {
        const p = this.seats[(after+j)%this.seats.length]
        if (!p.fold && p.stack && (p.bet<this.bet || (canBet && p.acted===null))) {
          this.actor = p
          return
        }
      }
    }
    options(p=this.actor) {
      const call = Math.min(p.stack,Math.max(0,this.bet-p.bet))
      const max = p.stack+p.bet
      const min = Math.min(max,this.bet+this.lastRaise)
      const canRaise = this.able.length>1 && max>this.bet &&
        (p.acted===null || this.bet-p.acted>=this.lastRaise)
      return {call,min,max,canRaise}
    }
    act(type,to) {
      const p = this.actor
      if (!p || this.done) throw Error('尚未轮到玩家')
      const {call,min,max,canRaise} = this.options()
      if (type==='fold' && call) {
        p.fold = true
        this.pay(p,0,'弃牌')
      } else if (type==='call') {
        this.pay(p,call,call?'跟注':'过牌')
      } else if (type==='raise' && canRaise && Number.isInteger(to) && to>=min && to<=max) {
        const old = this.bet
        this.lastRaise = Math.max(this.lastRaise,to-old)
        this.bet = to
        this.pay(p,to-p.bet,old?'加注':'下注')
      } else throw Error('无效操作')
      p.acted = this.bet
      this.findNext(p.i)
    }
    advance() {
      if (this.done || this.actor) throw Error('本轮尚未结束或已结算')
      if (this.street===3) return this.settle()
      this.street++
      this.cards.pop() // burn
      this.board.push(...this.cards.splice(this.street===1?-3:-1))
      this.bet = 0
      this.lastRaise = 2
      for (const p of this.seats) {
        p.acted = null
        p.bet = 0
        if (!p.fold) p.action = p.stack?'':'全下'
      }
      this.findNext(this.dealer)
    }
    bot() {
      const p = this.actor
      if (!p || !p.i) throw Error('需要用户操作')
      // Bots know only their own cards, the board and public betting information.
      const {call,min,max,canRaise} = this.options()
      const equity = analyze({hero:p.hand,board:this.board,opponents:this.live.length-1,samples:800,
        simulateOnly:true}).equity
      const rate = equity*this.live.length
      const price = call/(this.pot+call)
      const r = this.random()
      const strong = rate>1.35 && equity>price+.09
      if (canRaise && (strong?r<.42:r<.045) && (this.bet<12 || equity>.68)) {
        const size = Math.round((this.pot+call)*(.35+this.random()*.42))
        this.act('raise',Math.min(max,Math.max(min,this.bet+size)))
      } else if (call && (equity<price-.04 || (rate<.84 && r<.57) || (call>6 && rate<1.08 && r<.7))) {
        this.act('fold')
      } else this.act('call')
    }
    settle() {
      if (this.done) throw Error('已结算')
      this.done = true
      this.actor = null
      this.showdown = this.live.length>1
      if (this.showdown) for (const p of this.live) p.score=score([...p.hand,...this.board])
      const n = this.seats.length
      for (const {amount,eligible,contributors} of layers(this.seats)) {
        const refund = contributors.length===1
        const best = Math.max(...eligible.map(p=>p.score || 0))
        const winners = refund ? contributors : eligible.filter(p=>(p.score || 0)===best)
        if (!winners.length) throw Error('底池无人可领取')
        const order = p=>(p.i+n-this.dealer-1)%n
        winners.sort((a,b)=>order(a)-order(b))
        winners.forEach((p,i)=>{
          const value = Math.floor(amount/winners.length)+(i<amount%winners.length?1:0)
          p.stack += value
          if (!refund) p.prize += value
          this.awards.push({p,refund,value})
        })
      }
    }
  }

  // Price the hero's call using visible information only. Cap the pot at
  // hero's possible contribution and weight each side pot independently.
  function quote(hand) {
    const me = hand.seats[0]
    if (me.fold || hand.done) return null
    const call = hand.options(me).call
    const cap = me.total+call
    const pot = sum(hand.seats.map(p=>Math.min(cap,p.total)))
    const opponents = hand.live.length-1
    const position = {'UTG+1':'UTG',LJ:'MP',HJ:'MP','BTN/SB':'BTN'}[me.pos] || me.pos
    const data = {hero:me.hand,board:hand.board.slice(),opponents,position,villain:[]}
    const result = analyze(data)
    const shares = new Map([[opponents,result.equity],[0,1]])
    let expected = 0
    const capped = hand.seats.map(p=>({...p,total:p.i?Math.min(p.total,cap):cap}))
    for (const {amount,high} of layers(capped)) {
      const rivals = hand.live.filter(p=>p.i && p.stack+p.total>=high).length
      if (!shares.has(rivals)) shares.set(rivals,analyze({...data,opponents:rivals}).equity)
      expected += amount*shares.get(rivals)
    }
    const equity = pot+call ? expected/(pot+call) : result.equity
    const effective = Math.min(me.stack-call,Math.max(...hand.live.filter(p=>p.i).map(p=>p.stack)))
    return {data,result,pot,call,equity,threshold:call/(pot+call||1),ev:expected-call,
      spr:effective/(pot+call||1),side:shares.size>2 || pot<hand.pot}
  }
  const api = {Hand,quote,layers,streets,bb}
  if (typeof module!=='undefined') module.exports=api
  else root.Game=api
})(globalThis)
