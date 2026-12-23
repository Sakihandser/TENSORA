// Short messages in the lower right corner, for results of an action that need no answer.
(function(){
  'use strict';
  const {L,h}=window.StudyUI;
  let host=null;
  // kind: 'success' | 'info' | 'warning' | 'error'; actions: [[label, handler], …]
  function notify(text,{kind='success',actions=[],timeout}={}){
    host=host||document.body.appendChild(h('div.toast-host',{role:'status','aria-live':'polite'}));
    const close=()=>{clearTimeout(timer);toast.remove();};
    const toast=h('div.toast',{data:{kind}},h('span',{},text),
      ...actions.map(([label,run])=>h('button.toast-action',{type:'button',on:{click:()=>{close();run();}}},label)),
      h('button.toast-close',{type:'button','aria-label':L('关闭','Close'),on:{click:close}},'×'));
    while(host.childElementCount>3)host.firstChild.remove();
    host.append(toast);
    const wait=timeout??(kind==='error'?0:actions.length||kind==='warning'?12000:5000);
    const timer=wait?setTimeout(close,wait):0;
    return close;
  }
  window.tensoraNotify=notify;
})();
