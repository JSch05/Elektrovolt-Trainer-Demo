const buttons=[...document.querySelectorAll('[data-filter]')];
const fields=[...document.querySelectorAll('[data-year]')];
for(const button of buttons)button.addEventListener('click',()=>{
  const filter=button.dataset.filter;
  for(const other of buttons)other.setAttribute('aria-pressed',String(other===button));
  let shown=0;
  for(const field of fields){field.hidden=filter!=='alle'&&field.dataset.year!==filter;if(!field.hidden)shown++;}
  document.getElementById('count').textContent=shown+' Lernfelder';
});
