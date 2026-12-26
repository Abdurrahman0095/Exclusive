const $ = selector => document.querySelector(selector);
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const space = $('#space'), catalog = $('#catalog'), dialog = $('dialog');
const dishes = menu.flatMap(group => group.dishes);
const key = 'exclusive-cart-v1';
const byId = new Map(dishes.map(d=>[d.id,d]));
function lineKey({id,variant,addons}) {
  return [id,variant,...addons].join(':');
}
function selectedExtras(line){
  return extras.filter(e=>line.addons.includes(e.id));
}
function unitPrice(line){
  return byId.get(line.id).prices[line.variant]+selectedExtras(line).reduce((sum,e)=>sum+e.price,0);
}
const storageNotice=document.createElement('p');
storageNotice.id='storageNotice';
storageNotice.setAttribute('role','status');
storageNotice.hidden=true;
$('#items').before(storageNotice);
const temporaryKey=key+'-tab';
function storageWarning(temporary){
  storageNotice.hidden=false;
  storageNotice.textContent=temporary
    ? 'Браузер сохранил корзину только в этой вкладке. Не закрывайте её до отправки заказа.'
    : 'Браузер не смог сохранить корзину. Перед обновлением страницы скопируйте заказ.';
}
function validatedLines(saved){
    if(!Array.isArray(saved)) throw Error();
    const lines=new Map();
    for(const entry of saved){
      const {id,variant,addons,qty}=entry;
      const dish=byId.get(id);
      if(!dish || !Number.isInteger(variant) || !dish.prices[variant] ||
         !Number.isSafeInteger(qty) || qty<1 || qty>9999 ||
         !Array.isArray(addons) || (!dish.customizable && addons.length)) throw Error();
      const normalized=selectedExtras(entry).map(e=>e.id);
      if(normalized.length!==addons.length) throw Error();
      const line={id,variant,addons:normalized,qty};
      const k=lineKey(line);
      if(lines.has(k)) throw Error();
      lines.set(k,line);
    }
    return lines;
}
function restore(){
  try {
    let temporary=null;
    try { temporary=sessionStorage.getItem(temporaryKey); } catch {}
    const saved=JSON.parse(temporary ?? localStorage.getItem(key) ?? '[]');
    if(temporary!==null) storageWarning(true);
    return validatedLines(saved);
  } catch {
    try { sessionStorage.removeItem(temporaryKey); } catch {}
    try { localStorage.removeItem(key); } catch {}
    storageNotice.hidden=true;
    return new Map();
  }
}
const cart=restore();
const historyKey='exclusive-last-order-v1';
let lastOrder=null;
function rememberOrder(){
  lastOrder=JSON.stringify([...cart.values()]);
  try {
    localStorage.setItem(historyKey,lastOrder);
    try {sessionStorage.removeItem(historyKey)} catch {}
  } catch {
    try {sessionStorage.setItem(historyKey,lastOrder)} catch {}
  }
  $('#repeatHint').textContent='';
}
function previousOrder(){
  let data=lastOrder;
  if(!data) try {data=sessionStorage.getItem(historyKey)} catch {}
  if(!data) try {data=localStorage.getItem(historyKey)} catch {}
  return validatedLines(JSON.parse(data || '[]'));
}
$('#repeatOrder').onclick=()=>{
  const hint=$('#repeatHint');
  let previous;
  try {previous=previousOrder()} catch {
    hint.textContent='Не удалось восстановить прошлый заказ. Выберите блюда в меню.';
    return;
  }
  if(!previous.size){
    hint.textContent='Здесь пока нет заказов. Соберите первый заказ в меню.';
    return;
  }
  const same=previous.size===cart.size && [...previous].every(([k,line])=>cart.get(k)?.qty===line.qty);
  if(!same){
    for(const [k,line] of previous){
      line.qty+=cart.get(k)?.qty || 0;
      if(line.qty>9999){
        hint.textContent='В корзине слишком много порций. Уменьшите количество и попробуйте снова.';
        return;
      }
    }
    for(const [k,line] of previous) cart.set(k,line);
    commit();
  }
  hint.textContent='';
  dialog.showModal();
  dialog.scrollTop=0;
};

$('#burger').onclick = () => $('#burger').setAttribute('aria-expanded', $('nav').classList.toggle('open'));
$('header').addEventListener('click', event => {
  if (!event.target.closest('#burger')) {
    $('nav').classList.remove('open');
    $('#burger').setAttribute('aria-expanded', false);
  }
});
for(let i=0;i<32;i++){
  const spark = document.createElement('i');
  spark.style.cssText = 'left:'+Math.random()*100+'%;top:'+(30+Math.random()*65)+'%;animation-delay:-'+Math.random()*5+'s';
  $('#sparks').append(spark);
}
function food(index) {
  const image = document.createElement('span');
  image.className = 'food';
  image.style.setProperty('--pos', (index%3)*50+'% '+Math.floor(index/3)*50+'%');
  return image;
}
const orbit = [0,1,2,3,5,6,7,8].map(index => {
  const el = food(index);
  el.classList.add('sat');
  space.append(el);
  return el;
});

const period=2*Math.PI*5900;
let motions=[],inView=false,lastSize='';
function syncOrbit(){
  const running=inView && !document.hidden && !space.hidden && !reduced.matches;
  for(const motion of motions){
    if(running) motion.play();
    else motion.pause();
  }
}
function layoutOrbit(){
  const w=space.clientWidth,h=space.clientHeight;
  const size=[w,h,reduced.matches].join(':');
  if(!w || !h || size===lastSize) return;
  lastSize=size;
  const elapsed=motions[0]?.currentTime || 0;
  motions.forEach(m=>m.cancel());
  motions=[];
  // Sample the ellipse only when its dimensions change. The browser interpolates each frame.
  const path=Array.from({length:121},(_,i)=>{
    const angle=i*2*Math.PI/120;
    const depth=Math.sin(angle),x=w*.395*Math.cos(angle),y=h*.32*depth;
    return {transform:'translate(-50%,-50%) translate3d('+(x+y*.15)+'px,'+(y-x*.15)+'px,0) scale('+(.86+.19*depth)+')'};
  });
  orbit.forEach((el,i)=>{
    const phase=i/orbit.length;
    el.style.transform=path[i*15].transform;
    el.style.zIndex=phase>0 && phase<.5 ? 11 : 1;
    if(reduced.matches) return;
    const timing={duration:period,iterations:Infinity,delay:-period*phase};
    const move=el.animate(path,timing);
    const layer=el.animate([{zIndex:11},{zIndex:1},{zIndex:11}],{...timing,easing:'steps(2,end)'});
    move.currentTime=layer.currentTime=elapsed;
    motions.push(move,layer);
  });
  syncOrbit();
}
new ResizeObserver(layoutOrbit).observe(space);
new IntersectionObserver(([entry])=>{
  inView=entry.isIntersecting;
  syncOrbit();
}).observe(space);
new IntersectionObserver(([entry])=>{
  $('#sparks').style.animationPlayState=entry.isIntersecting?'running':'paused';
}).observe($('#home'));
document.addEventListener('visibilitychange',syncOrbit);
reduced.onchange=layoutOrbit;
layoutOrbit();
const money = value => value.toLocaleString('ru-RU')+' ₽';
function showCards(selected=-1, origins=[]){
  $('#cards').replaceChildren();
  [...$('#filters').children].forEach((el,i)=>{
    el.classList.toggle('active',i===selected+1);
    el.setAttribute('aria-pressed',i===selected+1);
  });
  menu.forEach((group,i)=>{
    if(selected!==-1 && i!==selected) return;
    group.dishes.forEach(d=>{
      const card=document.createElement('article');
      card.innerHTML='<small>'+group.category+'</small><h3>'+d.name+'</h3><p>'+d.description+
        '</p><div class="row"><strong>'+d.prices.join(' / ')+' ₽</strong><button class="choose">'+
        (d.customizable || d.prices.length>1 ? 'Выбрать' : 'В корзину')+'</button></div>';
      card.querySelector('button').onclick=()=>choose(d);
      $('#cards').append(card);

      const image=new Image();
      image.className='dish-photo';
      image.alt=d.name;
      image.loading='lazy';
      image.decoding='async';
      image.src='images/menu/'+d.id+'.png';
      card.firstChild.after(image);
      if(!reduced.matches){
        const source=origins[[0,1,2,3,5,6,7,8].indexOf(group.image)] || $('#filters').children[i+1].getBoundingClientRect();
        const dest=image.getBoundingClientRect();
        const x=source.left+source.width/2-dest.left-dest.width/2;
        const y=source.top-dest.top;
        const delay=selected===-1?i*85:0;
        card.animate([{opacity:0,translate:'0 30px'},{opacity:1,translate:'0 0'}],{duration:420,delay,fill:'backwards'});
        image.animate([{transform:'translate('+x+'px,'+y+'px) scale(.25) rotate(-18deg)'},{transform:'none'}],
          {duration:750,delay,easing:'cubic-bezier(.22,.75,.22,1)',fill:'backwards'});
      }
    });
  });
}
['Все',...menu.map(g=>g.category)].forEach((label,i)=>{
  const button=document.createElement('button');
  button.textContent=label;
  button.onclick=()=>showCards(i-1);
  $('#filters').append(button);
});
function openMenu(event){
  event.preventDefault();
  const origins=event.currentTarget===$('#plate') ? orbit.map(el=>el.getBoundingClientRect()) : [];
  space.hidden=$('#hint').hidden=true;
  catalog.hidden=false;
  showCards(-1,origins);
  $('#catalog h2').focus({preventScroll:true});
  $('#menu').scrollIntoView();
}
$('#plate').onclick=$('.cta').onclick=openMenu;
$('#fold').onclick=()=>{
  catalog.hidden=true;
  space.hidden=$('#hint').hidden=false;
  $('#plate').focus({preventScroll:true});
  $('#menu').scrollIntoView();
};
const options=$('#options'), form=$('#selection');
function selection(){
  const data=new FormData(form);
  return {id:form.dataset.id,variant:Number(data.get('variant')),addons:data.getAll('addon'),qty:1};
}
function preview(){
  $('#add').textContent='В корзину · '+money(unitPrice(selection()));
}
function choose(d){
  if(!d.customizable && d.prices.length===1){
    addLine({id:d.id,variant:0,addons:[],qty:1});
    return;
  }
  form.dataset.id=d.id;
  $('#dishTitle').textContent=d.name;
  $('#details').textContent=d.description;
  $('#variants').hidden=d.prices.length===1;
  $('#variants').innerHTML='<legend>Выберите цену</legend>'+d.prices.map((price,i)=>
    '<label><input type="radio" name="variant" value="'+i+'" '+(i?'':'checked')+'>'+money(price)+'</label>').join('');
  $('#extras').hidden=!d.customizable;
  $('#extras').innerHTML=d.customizable ? '<legend>Добавки по желанию</legend>'+extras.map(e=>
    '<label><input type="checkbox" name="addon" value="'+e.id+'">'+e.name+'<span>'+
    (e.price?'+'+money(e.price):'Бесплатно')+'</span></label>').join('') : '';
  preview();
  options.showModal();
}
form.onchange=preview;
form.onsubmit=e=>{
  e.preventDefault();
  addLine(selection());
  options.close();
};
$('#cancel').onclick=()=>options.close();

function addLine(line){
  const k=lineKey(line);
  const existing=cart.get(k);
  if(existing) existing.qty=Math.min(9999,existing.qty+1);
  else cart.set(k,line);
  commit();
}
function commit(){
  const data=JSON.stringify([...cart.values()]);
  try {
    localStorage.setItem(key,data);
    storageNotice.hidden=true;
    try { sessionStorage.removeItem(temporaryKey); } catch {}
  } catch {
    try {
      sessionStorage.setItem(temporaryKey,data);
      storageWarning(true);
    } catch {
      storageWarning(false);
    }
  }
  update();
}
const plural=new Intl.PluralRules('ru');
const checkout=$('#checkout'), statusText=$('#orderStatus'), manualCopy=$('#manualCopy');
const customer=$('#customer'), address=$('#address');
function resetOrderStatus(){
  statusText.textContent='';
  if(statusText.previousElementSibling!==checkout.querySelector('.orderButtons')){
    manualCopy.before(statusText);
  }
  for(const field of [customer,address]){
    field.removeAttribute('aria-invalid');
    field.removeAttribute('aria-describedby');
  }
  manualCopy.hidden=true;
  manualCopy.value='';
}
function syncMethod(){
  const delivery=checkout.elements.method.value==='Доставка';
  address.required=delivery;
  address.disabled=!delivery;
  $('#addressField').hidden=!delivery;
}
checkout.oninput=resetOrderStatus;
checkout.onchange=syncMethod;
window.addEventListener('pageshow',syncMethod);
syncMethod();

function orderText(){
  resetOrderStatus();
  if(!cart.size){
    statusText.textContent='Сначала добавьте блюдо из меню.';
    return '';
  }
  for(const field of [customer,address]){
    if(field.required && !field.value.trim()){
      statusText.textContent=field===customer?'Укажите имя.':'Укажите адрес доставки.';
      field.closest('label').after(statusText);
      field.setAttribute('aria-invalid','true');
      field.setAttribute('aria-describedby','orderStatus');
      field.focus({preventScroll:true});
      field.scrollIntoView({block:'center',behavior:'instant'});
      return '';
    }
  }
  const lines=['Заказ в Exclusive',''];
  let total=0;
  for(const line of cart.values()){
    const price=unitPrice(line), amount=price*line.qty;
    total+=amount;
    const additions=selectedExtras(line).map(e=>e.name).join(', ');
    lines.push(byId.get(line.id).name+(additions?' ('+additions+')':'')+
      ' — '+line.qty+' × '+money(price)+' = '+money(amount));
  }
  lines.push('', 'Итого: '+money(total), '', 'Имя: '+customer.value.trim(),
    'Способ получения: '+checkout.elements.method.value);
  if(address.required) lines.push('Адрес: '+address.value.trim());
  lines.push('Комментарий: '+($('#comment').value.trim() || '—'));
  return lines.join('\n');
}
// Count the entire draft in Unicode code points, including the cart and delivery details.
const draftLimit=4096;
checkout.onsubmit=event=>{
  event.preventDefault();
  const text=orderText();
  if(!text) return;
  const length=Array.from(text).length;
  if(length>draftLimit){
    statusText.textContent='В заказе '+length+' символов. Сократите текст до '+draftLimit+' или нажмите «Скопировать заказ» и отправьте его частями в Telegram.';
    statusText.scrollIntoView({block:'nearest',behavior:'instant'});
    return;
  }
  statusText.textContent='Нажмите "Отправить" в Telegram';
  rememberOrder();
  window.open('https://t.me/Abdurrahman0950?text='+encodeURIComponent(text),'_blank','noopener,noreferrer');
};
$('#copyOrder').onclick=async ()=>{
  const text=orderText();
  if(!text) return;
  try {
    await navigator.clipboard.writeText(text);
    statusText.textContent='Заказ скопирован.';
  } catch {
    manualCopy.hidden=false;
    manualCopy.value=text;
    manualCopy.focus();
    manualCopy.select();
    if(document.execCommand?.('copy')){
      manualCopy.hidden=true;
      statusText.textContent='Заказ скопирован.';
    } else {
      statusText.textContent='Скопируйте выделенный текст вручную.';
    }
  }
};
function update(){
  resetOrderStatus();
  checkout.hidden=!cart.size;
  let count=0,total=0;
  $('#items').innerHTML=[...cart].map(([k,line])=>{
    const d=byId.get(line.id), price=unitPrice(line);
    const notes=selectedExtras(line).map(e=>e.name+(e.price?' +'+money(e.price):'')).join(', ');
    count+=line.qty;
    total+=price*line.qty;
    return '<div class="cartLine" data-key="'+k+'"><div class="row"><b>'+d.name+'</b><strong>'+money(price*line.qty)+'</strong></div>'+
      (notes?'<small>'+notes+'</small>':'')+'<small>'+money(price)+' × '+line.qty+'</small>'+
      '<div class="row"><div class="step"><button data-action="minus" aria-label="Убрать одну порцию">−</button><b>'+line.qty+'</b>'+
      '<button data-action="plus" aria-label="Добавить одну порцию" '+(line.qty===9999?'disabled':'')+'>+</button></div>'+
      '<button data-action="remove">Удалить</button></div></div>';
  }).join('') || '<p>Корзина пуста. Добавьте блюдо из меню, чтобы оформить заказ.</p>';
  $('#count').textContent=count;
  $('#positions').textContent=cart.size+' '+({one:'позиция',few:'позиции',many:'позиций'})[plural.select(cart.size)];
  $('#subtotal').textContent=money(total);
  $('#total').innerHTML='<strong>Итого</strong><strong>'+money(total)+'</strong>';
}
$('#items').onclick=e=>{
  const button=e.target.closest('[data-action]');
  if(!button) return;
  const k=button.closest('.cartLine').dataset.key;
  const line=cart.get(k);
  const action=button.dataset.action;
  if(action==='remove' || (action==='minus' && line.qty===1)) cart.delete(k);
  else line.qty+=action==='plus'?1:-1;
  commit();
  const next=$('[data-key="'+k+'"] [data-action="'+action+'"]');
  (next || $('#close')).focus({preventScroll:true});
};
$('#basket').onclick=$('#viewCart').onclick=()=>dialog.showModal();
$('#close').onclick=()=>dialog.close();
$('#more').onclick=e=>{dialog.close();openMenu(e)};
update();
const quick = document.createElement('button');
quick.className='cta';
quick.id='quick';
quick.onclick=()=>dialog.showModal();
document.body.append(quick);
function syncQuick(){
  quick.hidden = !Number($('#count').textContent) || $('#basket').getBoundingClientRect().bottom > 0;
  quick.textContent='Корзина · '+$('#total').lastChild.textContent;
}
new MutationObserver(syncQuick).observe($('#count'),{childList:true});
window.addEventListener('scroll',syncQuick,{passive:true});
syncQuick();

