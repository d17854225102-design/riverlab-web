(function(root) {
  const {score, category, names, deck, ranks} = typeof module !== 'undefined' ? require('./poker.js') : root.Poker
  function describe({hero, board, villain}) {
    const [a,b] = hero
    const high = Math.max(a%13,b%13), low = Math.min(a%13,b%13)
    if (!board.length) {
      const combo = ranks[high] + ranks[low]
      if (high === low) return high >= 10 ? '大口袋对子 ' + combo + '，通常可以主动加注争取价值。' :
        '口袋对子 ' + combo + '，翻牌后若出现多张高牌，要重新评估牌力。'
      const suited = Math.floor(a/13) === Math.floor(b/13)
      return combo + (suited ? ' 同花' : ' 不同花') + '。' +
        (low >= 9 ? '两张大牌有机会击中强顶对，留意更好的踢脚。' :
          suited && high-low <= 2 ? '点数相近，有顺子与同花潜力，慎重面对大额再加注。' :
          '击中一对时仍要注意踢脚，避免用弱顶对投入过多。')
    }
    const cards = [...hero,...board]
    const value = score(cards), cat = category(value)
    if (board.length === 5 && value === score(board)) return '最佳五张都在公共牌上，你最多平分底池。'
    let label = names[cat]
    if (cat === 0) label = ranks[(value >> 16) & 15] + ' 高牌'
    if (cat === 1) {
      const pair = (value >> 16) & 15
      const highest = Math.max(...board.map(c => c%13))
      if (pair > highest) label = '超对'
      else if (pair === highest && hero.some(c => c%13 === pair)) label = '顶对'
      else if (!hero.some(c => c%13 === pair)) label = '公共牌上的一对'
    }
    if (cat === 8 && ((value >> 16) & 15) === 12) label = '皇家同花顺'
    let info = '当前为' + label + '。'
    if (board.length < 5 && cat < 4) {
      const unseen = deck.filter(c => !cards.includes(c) && !villain.includes(c))
      const next = unseen.map(c => category(score([...cards,c])))
      const flush = next.includes(5), straight = next.includes(4)
      const hits = next.filter(n => [4,5,8].includes(n)).length
      if (hits) info += '剩余 ' + unseen.length + ' 张未知牌中，' + hits + ' 张能在下一街组成' +
        (flush && straight ? '同花或顺子' : flush ? '同花' : '顺子') + '（含同花顺）。'
    }
    return info
  }

  function advise(state, result, pot, call) {
    const threshold = call / (pot + call)
    const {equity:e, win, loss, exact} = result
    const {position, board, opponents, hero, villain} = state
    const behind = e < threshold
    const close = Math.abs(e-threshold) <= (exact ? .005 : .015)
    const late = ['BTN','CO'].includes(position)
    const multi = opponents > 1
    const [a,b] = hero
    const weakOffsuit = a%13 !== b%13 && Math.floor(a/13) !== Math.floor(b/13) &&
      Math.min(a%13,b%13) < 7 && Math.max(a%13,b%13) < 11
    const boardOnly = board.length === 5 && score(board) === score([...state.hero,...board])
    const strength = e > Math.max(.6, 1/(opponents+1) + .22)
    const positionTip = multi ? '多人底池更易遇到强牌，减少边缘加注。' :
      late ? '若后续在有利位置，可根据对手的行动控制底池。' :
      '若后续要先行动，留出应对对手加注的空间。'
    let title, tip
    if (board.length === 5 && category(score(board)) === 8 && ((score(board) >> 16) & 15) === 12 ||
        exact && loss === 0 && win === 0) {
      title = call ? '跟注平分底池' : '可以过牌'
      tip = '所有剩余组合都平局，继续下注无法从跟注中多赢筹码。'
    } else if (exact && win === 1) {
      title = call ? '可以价值加注' : '可以价值下注'
      tip = '当前设定下必胜，考虑用对手愿意跟注的尺度获取价值。'
    } else if (!call) {
      if (boardOnly) {
        title = '建议过牌'
        tip = '没有更弱的牌能在摊牌时输给你。'
      } else if (strength && (board.length === 0 || category(score([...state.hero,...board])) >= 1)) {
        title = board.length ? '考虑价值下注' : '考虑主动加注'
        tip = '权益领先，先想清楚哪些更弱的牌会跟注。' + positionTip
      } else {
        title = '优先过牌'
        tip = (board.length === 5 ? '免费摊牌，避免只被更强的牌跟注。' : '若能免费继续，先保留现有权益。') + positionTip
      }
    } else if (!board.length && weakOffsuit && !villain.length && (position !== 'BB' || threshold > .25)) {
      title = '倾向弃牌'
      tip = '弱杂色牌在翻牌后很难兑现全部权益。若面对主动加注，对手往往强于这里假设的随机手牌。'
    } else if (close) {
      title = '跟注接近盈亏平衡'
      tip = '权益接近跟注门槛。若对手下注范围偏强，倾向弃牌。'
    } else if (behind) {
      title = '倾向弃牌'
      tip = '权益低于跟注门槛，按当前价格直接摊牌会亏损。' + (board.length < 5 ? '不要把所有改善牌型的牌都当成赢牌。' : '')
    } else {
      const raise = strength && !boardOnly && !multi &&
        (!board.length || category(score([...state.hero,...board])) >= 2)
      title = raise ? '跟注或价值加注' : '建议跟注'
      tip = (raise ? '跟注有利。若较弱的牌也会继续，可以加注。' : '权益高于跟注门槛。') +
        (board.length === 5 ? '河牌已无补牌机会，重点判断对手诈唬频率。' :
          !board.length && !villain.length ? '若面对加注，应按更强的对手范围重新评估。' + positionTip :
          positionTip)
    }
    return {threshold, title, tip, detail:describe(state)}
  }
  if (typeof module !== 'undefined') module.exports = advise
  else root.advise = advise
})(globalThis)
