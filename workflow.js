const buttons=()=>[...document.querySelectorAll('[data-workflow-tab]')];
export function openWorkflowPanel(name,{focus=false}={}){
 const target=document.getElementById('panel-'+name);if(!target)return;
 for(const panel of document.querySelectorAll('.workflow-panel'))panel.hidden=panel!==target;
 for(const button of buttons()){const selected=button.dataset.workflowTab===name;button.setAttribute('aria-selected',String(selected));button.tabIndex=selected?0:-1;if(selected&&focus)button.focus()}
 const aside=document.querySelector('aside');aside.scrollTop=0;
}
export function setupWorkflow(){
 for(const button of buttons()){
  button.onclick=()=>openWorkflowPanel(button.dataset.workflowTab);
  button.onkeydown=e=>{const all=buttons(),i=all.indexOf(button);let next;if(e.key==='ArrowRight'||e.key==='ArrowDown')next=(i+1)%all.length;else if(e.key==='ArrowLeft'||e.key==='ArrowUp')next=(i-1+all.length)%all.length;else if(e.key==='Home')next=0;else if(e.key==='End')next=all.length-1;else return;e.preventDefault();openWorkflowPanel(all[next].dataset.workflowTab,{focus:true})};
 }
 openWorkflowPanel('model');
}
