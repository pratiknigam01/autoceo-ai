if(!Uint8Array.prototype.toHex)Object.defineProperty(Uint8Array.prototype,'toHex',{value:function(){return Array.from(this,x=>x.toString(16).padStart(2,'0')).join('')}})
