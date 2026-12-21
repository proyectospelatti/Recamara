import * as T from 'three';
import {parts} from './parts.js';
const cache=[];
function model(slot){
  const {b,rod,end}=parts();
  const black=0x151919,steel=0x444a4b,grip=slot===1?0x71432c:slot===4?0x715d44:0x282e2a;
  if(slot===5){
    rod(black,[0,-.04,.01],[0,.096,-.04],.022);
    b(steel,[0,.1,-.04],[.086,.013,.021]);
    b(0x999e9e,[0,.1,-.15],[.008,.043,.21]);
    for(let i=0;i<9;i++)b(black,[0,.12,-.06-i*.009],[.009,.006,.004]);
  }else{
    const short=slot>2, length=short?(slot===3?.19:.23):slot===1?.57:.38;
    b(grip,[0,.008,.008],[.04,.121,.05],[.28,0,0],.004);
    b(black,[0,.02,-.04],[.014,.008,.067]);
    b(steel,[0,.04,-.04],[.01,.03,.01],[.2,0,0]);
    b(slot===4?0x858580:steel,[0,.081,-length/2+.044],[.046,.058,length],null,.004);
    for(let j=0;j<8;j++)b(black,[0,.085,.03-j*.007],[.048,.036,.003]);
    for(let i=0;i<6;i++)b(grip,[0,.049-i*.013,i*.003],[.042,.005,.042]);
    if(!short){
      b(grip,[0,.063,.16],[.049,.082,.243],[.1,0,0],.006);
      b(black,[0,.046,.281],[.057,.12,.022]);
      b(grip,[0,.072,-.289],[.065,.078,.192],null,.005);
      for(let i=0;i<9;i++)b(black,[0,.08,-.21-.02*i],[.066,.018,.012]);
    }
    rod(black,[0,.09,.01],[0,.09,short?-.21:-.623],.015);
    if(short){
      for(const sign of [-1,1]){
        b(black,[sign*.012,.117,.027],[.011,.013,.016]);
        b(0xe2e2cb,[sign*.011,.12,.036],[.003,.003,.002]);
      }
      b(black,[0,.116,.056-length],[.006,.012,.01]);
      b(0xc6ec83,[0,.12,.062-length],[.003,.004,.002]);
    }else b(black,[0,.136,0],[.03,.05,.045]);
  }
  const result=end(true);
  if(slot===5){
    const shape=new T.ConeGeometry(.022,.082,4);
    const tip=new T.Mesh(shape,new T.MeshStandardMaterial({color:0x999e9e}));
    tip.rotation.x=-Math.PI/2;tip.scale.x=.2;tip.position.set(0,.1,-.295);result.add(tip);
  }
  return result;
}
export function equip(gun,slot=0){
  if(gun.userData.slot===slot && gun.userData.mounted===gun.userData.kit)return;
  gun.userData.slot=slot;gun.userData.mounted=gun.userData.kit;
  for(const obj of gun.children){
    if(obj.name.startsWith('kit-')){
      obj.position.z=slot>=3?(obj.name==='kit-supp'?.414:obj.name==='kit-laser'?.22:0):0;
    }else if(obj.name==='flash')obj.position.z=(gun.userData.kit&1?-.797:-.624)+(slot>=3?.414:0);
    else if(obj.name==='sight')obj.visible=slot<3 && !(gun.userData.kit&28);
    else if(obj.name==='mag')obj.visible=slot<3;
    else obj.visible=slot===0 && !obj.name.startsWith('variant');
  }
  if(slot){
    const name='variant'+slot;
    let item=gun.getObjectByName(name);
    if(!item){item=(cache[slot]??=model(slot)).clone();item.name=name;gun.add(item)}
    item.visible=true;
  }
}
