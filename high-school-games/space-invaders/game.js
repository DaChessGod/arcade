var pas = { $libimports: {}};

var rtl = {

  version: 30101,

  quiet: false,
  debug_load_units: false,
  debug_rtti: false,

  $res : {},

  debug: function(){
    if (rtl.quiet || !console || !console.log) return;
    console.log(arguments);
  },

  error: function(s){
    rtl.debug('Error: ',s);
    throw s;
  },

  warn: function(s){
    rtl.debug('Warn: ',s);
  },

  checkVersion: function(v){
    if (rtl.version != v) throw "expected rtl version "+v+", but found "+rtl.version;
  },

  hiInt: Math.pow(2,53),

  hasString: function(s){
    return rtl.isString(s) && (s.length>0);
  },

  isArray: function(a) {
    return Array.isArray(a);
  },

  isFunction: function(f){
    return typeof(f)==="function";
  },

  isModule: function(m){
    return rtl.isObject(m) && rtl.hasString(m.$name) && (pas[m.$name]===m);
  },

  isImplementation: function(m){
    return rtl.isObject(m) && rtl.isModule(m.$module) && (m.$module.$impl===m);
  },

  isNumber: function(n){
    return typeof(n)==="number";
  },

  isObject: function(o){
    var s=typeof(o);
    return (typeof(o)==="object") && (o!=null);
  },

  isString: function(s){
    return typeof(s)==="string";
  },

  getNumber: function(n){
    return typeof(n)==="number"?n:NaN;
  },

  getChar: function(c){
    return ((typeof(c)==="string") && (c.length===1)) ? c : "";
  },

  getObject: function(o){
    return ((typeof(o)==="object") || (typeof(o)==='function')) ? o : null;
  },

  isTRecord: function(type){
    return (rtl.isObject(type) && type.hasOwnProperty('$new') && (typeof(type.$new)==='function'));
  },

  isPasClass: function(type){
    return (rtl.isObject(type) && type.hasOwnProperty('$classname') && rtl.isObject(type.$module));
  },

  isPasClassInstance: function(type){
    return (rtl.isObject(type) && rtl.isPasClass(type.$class));
  },

  hexStr: function(n,digits){
    return ("000000000000000"+n.toString(16).toUpperCase()).slice(-digits);
  },

  m_loading: 0,
  m_loading_intf: 1,
  m_intf_loaded: 2,
  m_loading_impl: 3, // loading all used unit
  m_initializing: 4, // running initialization
  m_initialized: 5,

  module: function(module_name, intfuseslist, intfcode, impluseslist){
    if (rtl.debug_load_units) rtl.debug('rtl.module name="'+module_name+'" intfuses='+intfuseslist+' impluses='+impluseslist);
    if (!rtl.hasString(module_name)) rtl.error('invalid module name "'+module_name+'"');
    if (!rtl.isArray(intfuseslist)) rtl.error('invalid interface useslist of "'+module_name+'"');
    if (!rtl.isFunction(intfcode)) rtl.error('invalid interface code of "'+module_name+'"');
    if (!(impluseslist==undefined) && !rtl.isArray(impluseslist)) rtl.error('invalid implementation useslist of "'+module_name+'"');

    if (pas[module_name])
      rtl.error('module "'+module_name+'" is already registered');

    var r = Object.create(rtl.tSectionRTTI);
    var module = r.$module = pas[module_name] = {
      $name: module_name,
      $intfuseslist: intfuseslist,
      $impluseslist: impluseslist,
      $state: rtl.m_loading,
      $intfcode: intfcode,
      $implcode: null,
      $impl: null,
      $rtti: r
    };
    if (impluseslist) module.$impl = {
          $module: module,
          $rtti: r
        };
  },

  exitcode: 0,

  run: function(module_name){
    try {
      if (!rtl.hasString(module_name)) module_name='program';
      if (rtl.debug_load_units) rtl.debug('rtl.run module="'+module_name+'"');
      rtl.initRTTI();
      var module = pas[module_name];
      if (!module) rtl.error('rtl.run module "'+module_name+'" missing');
      rtl.loadintf(module);
      rtl.loadimpl(module);
      if ((module_name=='program') || (module_name=='library')){
        if (rtl.debug_load_units) rtl.debug('running $main');
        var r = pas[module_name].$main();
        if (rtl.isNumber(r)) rtl.exitcode = r;
      }
    } catch(re) {
      if (!rtl.showUncaughtExceptions) {
        throw re
      } else {  
        if (!rtl.handleUncaughtException(re)) {
          rtl.showException(re);
          rtl.exitcode = 216;
        }  
      }
    } 
    return rtl.exitcode;
  },
  
  showException : function (re) {
    var errStack="";
    if (rtl.isObject(re) && re.hasOwnProperty('FJSError') && rtl.isObject(re.FJSError) && !(re.FJSError.stack==undefined)) // rtl Exception
      errStack=re.FJSError.stack
    else if (rtl.isObject(re) && re.hasOwnProperty('stack') && !(re.stack==undefined)) // native JS Error
      errStack=re.stack
    else
      errStack=re; // unknown object
    var errMsg = rtl.hasString(re.$classname) ? re.$classname : '';
    errMsg += ((errMsg) ? ': ' : '') + (re.hasOwnProperty('fMessage') ? re.fMessage : '');
    errMsg += ((errMsg) ? "\n" : '') + errStack;
    errMsg = "Uncaught Exception:\n" + errMsg;
    console.log(errMsg);
    alert(errMsg);
  },

  handleUncaughtException: function (e) {
    if (rtl.onUncaughtException) {
      try {
        rtl.onUncaughtException(e);
        return true;
      } catch (ee) {
        return false; 
      }
    } else {
      return false;
    }
  },

  loadintf: function(module){
    if (module.$state>rtl.m_loading_intf) return; // already finished
    if (rtl.debug_load_units) rtl.debug('loadintf: "'+module.$name+'"');
    if (module.$state===rtl.m_loading_intf)
      rtl.error('unit cycle detected "'+module.$name+'"');
    module.$state=rtl.m_loading_intf;
    // load interfaces of interface useslist
    rtl.loaduseslist(module,module.$intfuseslist,rtl.loadintf);
    // run interface
    if (rtl.debug_load_units) rtl.debug('loadintf: run intf of "'+module.$name+'"');
    module.$intfcode(module.$intfuseslist);
    // success
    module.$state=rtl.m_intf_loaded;
    // Note: units only used in implementations are not yet loaded (not even their interfaces)
  },

  loaduseslist: function(module,useslist,f){
    if (useslist==undefined) return;
    var len = useslist.length;
    for (var i = 0; i<len; i++) {
      var unitname=useslist[i];
      if (rtl.debug_load_units) rtl.debug('loaduseslist of "'+module.$name+'" uses="'+unitname+'"');
      if (pas[unitname]==undefined)
        rtl.error('module "'+module.$name+'" misses "'+unitname+'"');
      f(pas[unitname]);
    }
  },

  loadimpl: function(module){
    if (module.$state>=rtl.m_loading_impl) return; // already processing
    if (module.$state<rtl.m_intf_loaded) rtl.error('loadimpl: interface not loaded of "'+module.$name+'"');
    if (rtl.debug_load_units) rtl.debug('loadimpl: load uses of "'+module.$name+'"');
    module.$state=rtl.m_loading_impl;
    // load interfaces of implementation useslist
    rtl.loaduseslist(module,module.$impluseslist,rtl.loadintf);
    // load implementation of interfaces useslist
    rtl.loaduseslist(module,module.$intfuseslist,rtl.loadimpl);
    // load implementation of implementation useslist
    rtl.loaduseslist(module,module.$impluseslist,rtl.loadimpl);
    // Note: At this point all interfaces used by this unit are loaded. If
    //   there are implementation uses cycles some used units might not yet be
    //   initialized. This is by design.
    // run implementation
    if (rtl.debug_load_units) rtl.debug('loadimpl: run impl of "'+module.$name+'"');
    if (rtl.isFunction(module.$implcode)) module.$implcode(module.$impluseslist);
    // run initialization
    if (rtl.debug_load_units) rtl.debug('loadimpl: run init of "'+module.$name+'"');
    module.$state=rtl.m_initializing;
    if (rtl.isFunction(module.$init)) module.$init();
    // unit initialized
    module.$state=rtl.m_initialized;
  },

  createCallback: function(scope, fn){
    var cb;
    if (typeof(fn)==='string'){
      if (!scope.hasOwnProperty('$events')) scope.$events = {};
      cb = scope.$events[fn];
      if (cb) return cb;
      scope.$events[fn] = cb = function(){
        return scope[fn].apply(scope,arguments);
      };
    } else {
      cb = function(){
        return fn.apply(scope,arguments);
      };
    };
    cb.scope = scope;
    cb.fn = fn;
    return cb;
  },

  createSafeCallback: function(scope, fn){
    var cb;
    if (typeof(fn)==='string'){
      if (!scope[fn]) return null;
      if (!scope.hasOwnProperty('$events')) scope.$events = {};
      cb = scope.$events[fn];
      if (cb) return cb;
      scope.$events[fn] = cb = function(){
        try{
          return scope[fn].apply(scope,arguments);
        } catch (err) {
          if (!rtl.handleUncaughtException(err)) throw err;
        }
      };
    } else if(!fn) {
      return null;
    } else {
      cb = function(){
        try{
          return fn.apply(scope,arguments);
        } catch (err) {
          if (!rtl.handleUncaughtException(err)) throw err;
        }
      };
    };
    cb.scope = scope;
    cb.fn = fn;
    return cb;
  },

  eqCallback: function(a,b){
    // can be a function or a function wrapper
    if (a===b){
      return true;
    } else {
      return (a!=null) && (b!=null) && (a.fn) && (a.scope===b.scope) && (a.fn===b.fn);
    }
  },

  initStruct: function(c,parent,name){
    if ((parent.$module) && (parent.$module.$impl===parent)) parent=parent.$module;
    c.$parent = parent;
    if (rtl.isModule(parent)){
      c.$module = parent;
      c.$name = name;
    } else {
      c.$module = parent.$module;
      c.$name = parent.$name+'.'+name;
    };
    return parent;
  },

  initClass: function(c,parent,name,initfn,rttiname){
    parent[name] = c;
    c.$class = c; // Note: o.$class === Object.getPrototypeOf(o)
    c.$classname = rttiname?rttiname:name;
    parent = rtl.initStruct(c,parent,name);
    c.$fullname = parent.$name+'.'+name;
    // rtti
    if (rtl.debug_rtti) rtl.debug('initClass '+c.$fullname);
    var t = c.$module.$rtti.$Class(c.$classname,{ "class": c });
    c.$rtti = t;
    if (rtl.isObject(c.$ancestor)) t.ancestor = c.$ancestor.$rtti;
    if (!t.ancestor) t.ancestor = null;
    // init members
    initfn.call(c);
  },

  createClass: function(parent,name,ancestor,initfn,rttiname){
    // create a normal class,
    // ancestor must be null or a normal class,
    // the root ancestor can be an external class
    var c = null;
    if (ancestor != null){
      c = Object.create(ancestor);
      c.$ancestor = ancestor;
      // Note:
      // if root is an "object" then c.$ancestor === Object.getPrototypeOf(c)
      // if root is a "function" then c.$ancestor === c.__proto__, Object.getPrototypeOf(c) returns the root
    } else {
      c = { $ancestor: null };
      c.$create = function(fn,args){
        if (args == undefined) args = [];
        var o = Object.create(this);
        o.$init();
        try{
          if (typeof(fn)==="string"){
            o[fn].apply(o,args);
          } else {
            fn.apply(o,args);
          };
          o.AfterConstruction();
        } catch($e){
          // do not call BeforeDestruction
          if (o.Destroy) o.Destroy();
          o.$final();
          throw $e;
        }
        return o;
      };
      c.$destroy = function(fnname){
        this.BeforeDestruction();
        if (this[fnname]) this[fnname]();
        this.$final();
      };
    };
    rtl.initClass(c,parent,name,initfn,rttiname);
  },

  createClassExt: function(parent,name,ancestor,newinstancefnname,initfn,rttiname){
    // Create a class using an external ancestor.
    // If newinstancefnname is given, use that function to create the new object.
    // If exist call BeforeDestruction and AfterConstruction.
    var isFunc = rtl.isFunction(ancestor);
    var c = null;
    if (isFunc){
      // create pascal class descendent from JS function
      c = Object.create(ancestor.prototype);
      c.$ancestorfunc = ancestor;
      c.$ancestor = null; // no pascal ancestor
    } else if (ancestor.$func){
      // create pascal class descendent from a pascal class descendent of a JS function
      isFunc = true;
      c = Object.create(ancestor);
      c.$ancestor = ancestor;
    } else {
      c = Object.create(ancestor);
      c.$ancestor = null; // no pascal ancestor
    }
    c.$create = function(fn,args){
      if (args == undefined) args = [];
      var o = null;
      if (newinstancefnname.length>0){
        o = this[newinstancefnname](fn,args);
      } else if(isFunc) {
        o = new this.$func(args);
      } else {
        o = Object.create(c);
      }
      if (o.$init) o.$init();
      try{
        if (typeof(fn)==="string"){
          this[fn].apply(o,args);
        } else {
          fn.apply(o,args);
        };
        if (o.AfterConstruction) o.AfterConstruction();
      } catch($e){
        // do not call BeforeDestruction
        if (o.Destroy) o.Destroy();
        if (o.$final) o.$final();
        throw $e;
      }
      return o;
    };
    c.$destroy = function(fnname){
      if (this.BeforeDestruction) this.BeforeDestruction();
      if (this[fnname]) this[fnname]();
      if (this.$final) this.$final();
    };
    rtl.initClass(c,parent,name,initfn,rttiname);
    if (isFunc){
      function f(){}
      f.prototype = c;
      c.$func = f;
    }
  },

  createHelper: function(parent,name,ancestor,initfn,rttiname){
    // create a helper,
    // ancestor must be null or a helper,
    var c = null;
    if (ancestor != null){
      c = Object.create(ancestor);
      c.$ancestor = ancestor;
      // c.$ancestor === Object.getPrototypeOf(c)
    } else {
      c = { $ancestor: null };
    };
    parent[name] = c;
    c.$class = c; // Note: o.$class === Object.getPrototypeOf(o)
    c.$classname = rttiname?rttiname:name;
    parent = rtl.initStruct(c,parent,name);
    c.$fullname = parent.$name+'.'+name;
    // rtti
    var t = c.$module.$rtti.$Helper(c.$classname,{ "helper": c });
    c.$rtti = t;
    if (rtl.isObject(ancestor)) t.ancestor = ancestor.$rtti;
    if (!t.ancestor) t.ancestor = null;
    // init members
    initfn.call(c);
  },

  tObjectDestroy: "Destroy",

  free: function(obj,name){
    if (obj[name]==null) return null;
    obj[name].$destroy(rtl.tObjectDestroy);
    obj[name]=null;
  },

  freeLoc: function(obj){
    if (obj==null) return null;
    obj.$destroy(rtl.tObjectDestroy);
    return null;
  },

  hideProp: function(o,p,v){
    Object.defineProperty(o,p, {
      enumerable: false,
      configurable: true,
      writable: true
    });
    if(arguments.length>2){ o[p]=v; }
  },

  recNewT: function(parent,name,initfn,full){
    // create new record type
    var t = {};
    if (parent) parent[name] = t;
    var h = rtl.hideProp;
    if (full){
      rtl.initStruct(t,parent,name);
      t.$record = t;
      h(t,'$record');
      h(t,'$name');
      h(t,'$parent');
      h(t,'$module');
      h(t,'$initSpec');
    }
    initfn.call(t);
    if (!t.$new){
      t.$new = function(){ return Object.create(t); };
    }
    t.$clone = function(r){ return t.$new().$assign(r); };
    h(t,'$new');
    h(t,'$clone');
    h(t,'$eq');
    h(t,'$assign');
    return t;
  },

  is: function(instance,type){
    return type.isPrototypeOf(instance) || (instance===type);
  },

  isExt: function(instance,type,mode){
    // mode===1 means instance must be a Pascal class instance
    // mode===2 means instance must be a Pascal class
    // Notes:
    // isPrototypeOf and instanceof return false on equal
    // isPrototypeOf does not work for Date.isPrototypeOf(new Date())
    //   so if isPrototypeOf is false test with instanceof
    // instanceof needs a function on right side
    if (instance == null) return false; // Note: ==null checks for undefined too
    if ((typeof(type) !== 'object') && (typeof(type) !== 'function')) return false;
    if (instance === type){
      if (mode===1) return false;
      if (mode===2) return rtl.isPasClass(instance);
      return true;
    }
    if (type.isPrototypeOf && type.isPrototypeOf(instance)){
      if (mode===1) return rtl.isPasClassInstance(instance);
      if (mode===2) return rtl.isPasClass(instance);
      return true;
    }
    if ((typeof type == 'function') && (instance instanceof type)) return true;
    return false;
  },

  Exception: null,
  EInvalidCast: null,
  EAbstractError: null,
  ERangeError: null,
  EIntOverflow: null,
  EPropWriteOnly: null,

  raiseE: function(typename){
    var t = rtl[typename];
    if (t==null){
      var mod = pas.SysUtils;
      if (!mod) mod = pas.sysutils;
      if (!mod) mod = pas["System.SysUtils"];
      if (mod){
        t = mod[typename];
        if (!t) t = mod[typename.toLowerCase()];
        if (!t) t = mod['Exception'];
        if (!t) t = mod['exception'];
      }
      if (t) rtl[typename]=t;
    }
    if (t) {
      
      if (t.Create){
        var e = t.$create("Create");
      } else if (t.create) {
        var e = t.$create("create");
      }
      if (e) {
        e.FJSError = new Error;
        throw e ;
      }
    }
    if (typename === "EInvalidCast") throw new Error("invalid type cast");
    if (typename === "EAbstractError") throw new Error("Abstract method called");
    if (typename === "ERangeError") throw new Error("range error");
    throw typename;
  },

  as: function(instance,type){
    if((instance === null) || rtl.is(instance,type)) return instance;
    rtl.raiseE("EInvalidCast");
  },

  asExt: function(instance,type,mode){
    if((instance === null) || rtl.isExt(instance,type,mode)) return instance;
    rtl.raiseE("EInvalidCast");
  },

  createInterface: function(module, name, guid, fnnames, ancestor, initfn, rttiname){
    //console.log('createInterface name="'+name+'" guid="'+guid+'" names='+fnnames);
    var i = ancestor?Object.create(ancestor):{};
    module[name] = i;
    i.$module = module;
    i.$name = rttiname?rttiname:name;
    i.$fullname = module.$name+'.'+i.$name;
    i.$guid = guid;
    i.$guidr = null;
    i.$names = fnnames?fnnames:[];
    if (rtl.isFunction(initfn)){
      // rtti
      if (rtl.debug_rtti) rtl.debug('createInterface '+i.$fullname);
      var t = i.$module.$rtti.$Interface(i.$name,{ "interface": i, module: module });
      i.$rtti = t;
      if (ancestor) t.ancestor = ancestor.$rtti;
      if (!t.ancestor) t.ancestor = null;
      initfn.call(i);
    }
    return i;
  },

  strToGUIDR: function(s,g){
    var p = 0;
    function n(l){
      var h = s.substr(p,l);
      p+=l;
      return parseInt(h,16);
    }
    p+=1; // skip {
    g.D1 = n(8);
    p+=1; // skip -
    g.D2 = n(4);
    p+=1; // skip -
    g.D3 = n(4);
    p+=1; // skip -
    if (!g.D4) g.D4=[];
    g.D4[0] = n(2);
    g.D4[1] = n(2);
    p+=1; // skip -
    for(var i=2; i<8; i++) g.D4[i] = n(2);
    return g;
  },

  guidrToStr: function(g){
    if (g.$intf) return g.$intf.$guid;
    var h = rtl.hexStr;
    var s='{'+h(g.D1,8)+'-'+h(g.D2,4)+'-'+h(g.D3,4)+'-'+h(g.D4[0],2)+h(g.D4[1],2)+'-';
    for (var i=2; i<8; i++) s+=h(g.D4[i],2);
    s+='}';
    return s;
  },

  createTGUID: function(guid){
    var TGuid = (pas.System)?pas.System.TGuid:pas.system.tguid;
    var g = rtl.strToGUIDR(guid,TGuid.$new());
    return g;
  },

  getIntfGUIDR: function(intfTypeOrVar){
    if (!intfTypeOrVar) return null;
    if (!intfTypeOrVar.$guidr){
      var g = rtl.createTGUID(intfTypeOrVar.$guid);
      if (!intfTypeOrVar.hasOwnProperty('$guid')) intfTypeOrVar = Object.getPrototypeOf(intfTypeOrVar);
      g.$intf = intfTypeOrVar;
      intfTypeOrVar.$guidr = g;
    }
    return intfTypeOrVar.$guidr;
  },

  addIntf: function (aclass, intf, map){
    function jmp(fn){
      if (typeof(fn)==="function"){
        return function(){ return fn.apply(this.$o,arguments); };
      } else {
        return function(){ rtl.raiseE('EAbstractError'); };
      }
    }
    if(!map) map = {};
    var t = intf;
    var item = Object.create(t);
    if (!aclass.hasOwnProperty('$intfmaps')) aclass.$intfmaps = {};
    aclass.$intfmaps[intf.$guid] = item;
    do{
      var names = t.$names;
      if (!names) break;
      for (var i=0; i<names.length; i++){
        var intfname = names[i];
        var fnname = map[intfname];
        if (!fnname) fnname = intfname;
        //console.log('addIntf: intftype='+t.$name+' index='+i+' intfname="'+intfname+'" fnname="'+fnname+'" old='+typeof(item[intfname]));
        item[intfname] = jmp(aclass[fnname]);
      }
      t = Object.getPrototypeOf(t);
    }while(t!=null);
  },

  getIntfG: function (obj, guid, query){
    if (!obj) return null;
    //console.log('getIntfG: obj='+obj.$classname+' guid='+guid+' query='+query);
    // search
    var maps = obj.$intfmaps;
    if (!maps) return null;
    var item = maps[guid];
    if (!item) return null;
    // check delegation
    //console.log('getIntfG: obj='+obj.$classname+' guid='+guid+' query='+query+' item='+typeof(item));
    if (typeof item === 'function') return item.call(obj); // delegate. Note: COM contains _AddRef
    // check cache
    var intf = null;
    if (obj.$interfaces){
      intf = obj.$interfaces[guid];
      //console.log('getIntfG: obj='+obj.$classname+' guid='+guid+' cache='+typeof(intf));
    }
    if (!intf){ // intf can be undefined!
      intf = Object.create(item);
      intf.$o = obj;
      if (!obj.$interfaces) obj.$interfaces = {};
      obj.$interfaces[guid] = intf;
    }
    if (typeof(query)==='object'){
      // called by queryIntfT
      var o = null;
      if (intf.QueryInterface(rtl.getIntfGUIDR(query),
          {get:function(){ return o; }, set:function(v){ o=v; }}) === 0){
        return o;
      } else {
        return null;
      }
    } else if(query===2){
      // called by TObject.GetInterfaceByStr
      if (intf.$kind === 'com') intf._AddRef();
    }
    return intf;
  },

  getIntfT: function(obj,intftype){
    return rtl.getIntfG(obj,intftype.$guid);
  },

  queryIntfT: function(obj,intftype){
    return rtl.getIntfG(obj,intftype.$guid,intftype);
  },

  queryIntfIsT: function(obj,intftype){
    var i = rtl.getIntfG(obj,intftype.$guid);
    if (!i) return false;
    if (i.$kind === 'com') i._Release();
    return true;
  },

  asIntfT: function (obj,intftype){
    var i = rtl.getIntfG(obj,intftype.$guid);
    if (i!==null) return i;
    rtl.raiseEInvalidCast();
  },

  intfIsIntfT: function(intf,intftype){
    return (intf!==null) && rtl.queryIntfIsT(intf.$o,intftype);
  },

  intfAsIntfT: function (intf,intftype){
    if (!intf) return null;
    var i = rtl.getIntfG(intf.$o,intftype.$guid);
    if (i) return i;
    rtl.raiseEInvalidCast();
  },

  intfIsClass: function(intf,classtype){
    return (intf!=null) && (rtl.is(intf.$o,classtype));
  },

  intfAsClass: function(intf,classtype){
    if (intf==null) return null;
    return rtl.as(intf.$o,classtype);
  },

  intfToClass: function(intf,classtype){
    if ((intf!==null) && rtl.is(intf.$o,classtype)) return intf.$o;
    return null;
  },

  // interface reference counting
  intfRefs: { // base object for temporary interface variables
    ref: function(id,intf){
      // called for temporary interface references needing delayed release
      var old = this[id];
      //console.log('rtl.intfRefs.ref: id='+id+' old="'+(old?old.$name:'null')+'" intf="'+(intf?intf.$name:'null')+' $o='+(intf?intf.$o:'null'));
      if (old){
        // called again, e.g. in a loop
        delete this[id];
        old._Release(); // may fail
      }
      if(intf) {
        this[id]=intf;
      }
      return intf;
    },
    free: function(){
      //console.log('rtl.intfRefs.free...');
      for (var id in this){
        if (this.hasOwnProperty(id)){
          var intf = this[id];
          if (intf){
            //console.log('rtl.intfRefs.free: id='+id+' '+intf.$name+' $o='+intf.$o.$classname);
            intf._Release();
          }
        }
      }
    }
  },

  createIntfRefs: function(){
    //console.log('rtl.createIntfRefs');
    return Object.create(rtl.intfRefs);
  },

  setIntfP: function(path,name,value,skipAddRef){
    var old = path[name];
    //console.log('rtl.setIntfP path='+path+' name='+name+' old="'+(old?old.$name:'null')+'" value="'+(value?value.$name:'null')+'"');
    if (old === value) return;
    if (old !== null){
      path[name]=null;
      old._Release();
    }
    if (value !== null){
      if (!skipAddRef) value._AddRef();
      path[name]=value;
    }
  },

  setIntfL: function(old,value,skipAddRef){
    //console.log('rtl.setIntfL old="'+(old?old.$name:'null')+'" value="'+(value?value.$name:'null')+'"');
    if (old !== value){
      if (value!==null){
        if (!skipAddRef) value._AddRef();
      }
      if (old!==null){
        old._Release();  // Release after AddRef, to avoid double Release if Release creates an exception
      }
    } else if (skipAddRef){
      if (old!==null){
        old._Release();  // value has an AddRef
      }
    }
    return value;
  },

  _AddRef: function(intf){
    //if (intf) console.log('rtl._AddRef intf="'+(intf?intf.$name:'null')+'"');
    if (intf) intf._AddRef();
    return intf;
  },

  _Release: function(intf){
    //if (intf) console.log('rtl._Release intf="'+(intf?intf.$name:'null')+'"');
    if (intf) intf._Release();
    return intf;
  },

  _ReleaseArray: function(a,dim){
    if (!a) return null;
    for (var i=0; i<a.length; i++){
      if (dim<=1){
        if (a[i]) a[i]._Release();
      } else {
        rtl._ReleaseArray(a[i],dim-1);
      }
    }
    return null;
  },

  trunc: function(a){
    return a<0 ? Math.ceil(a) : Math.floor(a);
  },

  checkMethodCall: function(obj,type){
    if (rtl.isObject(obj) && rtl.is(obj,type)) return;
    rtl.raiseE("EInvalidCast");
  },

  oc: function(i){
    // overflow check integer
    if ((Math.floor(i)===i) && (i>=-0x1fffffffffffff) && (i<=0x1fffffffffffff)) return i;
    rtl.raiseE('EIntOverflow');
  },

  rc: function(i,minval,maxval){
    // range check integer
    if ((Math.floor(i)===i) && (i>=minval) && (i<=maxval)) return i;
    rtl.raiseE('ERangeError');
  },

  rcc: function(c,minval,maxval){
    // range check char
    if ((typeof(c)==='string') && (c.length===1)){
      var i = c.charCodeAt(0);
      if ((i>=minval) && (i<=maxval)) return c;
    }
    rtl.raiseE('ERangeError');
  },

  rcSetCharAt: function(s,index,c){
    // range check setCharAt
    if ((typeof(s)!=='string') || (index<0) || (index>=s.length)) rtl.raiseE('ERangeError');
    return rtl.setCharAt(s,index,c);
  },

  rcCharAt: function(s,index){
    // range check charAt
    if ((typeof(s)!=='string') || (index<0) || (index>=s.length)) rtl.raiseE('ERangeError');
    return s.charAt(index);
  },

  rcArrR: function(arr,index){
    // range check read array
    if (Array.isArray(arr) && (typeof(index)==='number') && (index>=0) && (index<arr.length)){
      if (arguments.length>2){
        // arr,index1,index2,...
        arr=arr[index];
        for (var i=2; i<arguments.length; i++) arr=rtl.rcArrR(arr,arguments[i]);
        return arr;
      }
      return arr[index];
    }
    rtl.raiseE('ERangeError');
  },

  rcArrW: function(arr,index,value){
    // range check write array
    // arr,index1,index2,...,value
    for (var i=3; i<arguments.length; i++){
      arr=rtl.rcArrR(arr,index);
      index=arguments[i-1];
      value=arguments[i];
    }
    if (Array.isArray(arr) && (typeof(index)==='number') && (index>=0) && (index<arr.length)){
      return arr[index]=value;
    }
    rtl.raiseE('ERangeError');
  },

  length: function(arr){
    return (arr == null) ? 0 : arr.length;
  },

  arrayRef: function(a){
    if (a!=null) rtl.hideProp(a,'$pas2jsrefcnt',1);
    return a;
  },

  arraySetLength: function(arr,defaultvalue,newlength){
    var stack = [];
    var s = 9999;
    for (var i=2; i<arguments.length; i++){
      var j = arguments[i];
      if (j==='s'){ s = i-2; }
      else {
        stack.push({ dim:j+0, a:null, i:0, src:null });
      }
    }
    var dimmax = stack.length-1;
    var depth = 0;
    var lastlen = 0;
    var item = null;
    var a = null;
    var src = arr;
    var srclen = 0, oldlen = 0;
    do{
      if (depth>0){
        item=stack[depth-1];
        src = (item.src && item.src.length>item.i)?item.src[item.i]:null;
      }
      if (!src){
        a = [];
        srclen = 0;
        oldlen = 0;
      } else if (src.$pas2jsrefcnt>0 || depth>=s){
        a = [];
        srclen = src.length;
        oldlen = srclen;
      } else {
        a = src;
        srclen = 0;
        oldlen = a.length;
      }
      lastlen = stack[depth].dim;
      a.length = lastlen;
      if (depth>0){
        item.a[item.i]=a;
        item.i++;
        if ((lastlen===0) && (item.i<item.a.length)) continue;
      }
      if (lastlen>0){
        if (depth<dimmax){
          item = stack[depth];
          item.a = a;
          item.i = 0;
          item.src = src;
          depth++;
          continue;
        } else {
          if (srclen>lastlen) srclen=lastlen;
          if (rtl.isArray(defaultvalue)){
            // array of dyn array
            for (var i=0; i<srclen; i++) a[i]=src[i];
            for (var i=oldlen; i<lastlen; i++) a[i]=[];
          } else if (rtl.isObject(defaultvalue)) {
            if (rtl.isTRecord(defaultvalue)){
              // array of record
              for (var i=0; i<srclen; i++) a[i]=defaultvalue.$clone(src[i]);
              for (var i=oldlen; i<lastlen; i++) a[i]=defaultvalue.$new();
            } else {
              // array of set
              for (var i=0; i<srclen; i++) a[i]=rtl.refSet(src[i]);
              for (var i=oldlen; i<lastlen; i++) a[i]={};
            }
          } else {
            for (var i=0; i<srclen; i++) a[i]=src[i];
            for (var i=oldlen; i<lastlen; i++) a[i]=defaultvalue;
          }
        }
      }
      // backtrack
      while ((depth>0) && (stack[depth-1].i>=stack[depth-1].dim)){
        depth--;
      };
      if (depth===0){
        if (dimmax===0) return a;
        return stack[0].a;
      }
    }while (true);
  },

  arrayEq: function(a,b){
    if (a===null) return b===null;
    if (b===null) return false;
    if (a.length!==b.length) return false;
    for (var i=0; i<a.length; i++) if (a[i]!==b[i]) return false;
    return true;
  },

  arrayClone: function(type,src,srcpos,endpos,dst,dstpos){
    // type: 0 for references, "refset" for calling refSet(), a function for new type()
    // src must not be null
    // This function does not range check.
    if(type === 'refSet') {
      for (; srcpos<endpos; srcpos++) dst[dstpos++] = rtl.refSet(src[srcpos]); // ref set
    } else if (type === 'slice'){
      for (; srcpos<endpos; srcpos++) dst[dstpos++] = src[srcpos].slice(0); // clone static array of simple types
    } else if (typeof(type)==='function'){
      for (; srcpos<endpos; srcpos++) dst[dstpos++] = type(src[srcpos]); // clone function
    } else if (rtl.isTRecord(type)){
      for (; srcpos<endpos; srcpos++) dst[dstpos++] = type.$clone(src[srcpos]); // clone record
    }  else {
      for (; srcpos<endpos; srcpos++) dst[dstpos++] = src[srcpos]; // reference
    };
  },

  arrayConcat: function(type){
    // type: see rtl.arrayClone
    var a = [];
    var l = 0;
    for (var i=1; i<arguments.length; i++){
      var src = arguments[i];
      if (src !== null) l+=src.length;
    };
    a.length = l;
    l=0;
    for (var i=1; i<arguments.length; i++){
      var src = arguments[i];
      if (src === null) continue;
      rtl.arrayClone(type,src,0,src.length,a,l);
      l+=src.length;
    };
    return a;
  },

  arrayConcatN: function(){
    var a = null;
    for (var i=0; i<arguments.length; i++){
      var src = arguments[i];
      if (src === null) continue;
      if (a===null){
        a=rtl.arrayRef(src); // Note: concat(a) does not clone
      } else if (a['$pas2jsrefcnt']){
        a=a.concat(src); // clone a and append src
      } else {
        for (var i=0; i<src.length; i++){
          a.push(src[i]);
        }
      }
    };
    return a;
  },

  arrayPush: function(type,a){
    if(a===null){
      a=[];
    } else if (a['$pas2jsrefcnt']){
      a=rtl.arrayCopy(type,a,0,a.length);
    }
    rtl.arrayClone(type,arguments,2,arguments.length,a,a.length);
    return a;
  },

  arrayPushN: function(a){
    if(a===null){
      a=[];
    } else if (a['$pas2jsrefcnt']){
      a=a.concat();
    }
    for (var i=1; i<arguments.length; i++){
      a.push(arguments[i]);
    }
    return a;
  },

  arrayCopy: function(type, srcarray, index, count){
    // type: see rtl.arrayClone
    // if count is missing, use srcarray.length
    if (srcarray === null) return [];
    if (index < 0) index = 0;
    if (count === undefined) count=srcarray.length;
    var end = index+count;
    if (end>srcarray.length) end = srcarray.length;
    if (index>=end) return [];
    if (type===0){
      return srcarray.slice(index,end);
    } else {
      var a = [];
      a.length = end-index;
      rtl.arrayClone(type,srcarray,index,end,a,0);
      return a;
    }
  },

  arrayInsert: function(item, arr, index){
    if (arr){
      arr.splice(index,0,item);
      return arr;
    } else {
      return [item];
    }
  },

  setCharAt: function(s,index,c){
    return s.substr(0,index)+c+s.substr(index+1);
  },

  getResStr: function(mod,name){
    var rs = mod.$resourcestrings[name];
    return rs.current?rs.current:rs.org;
  },

  createSet: function(){
    var s = {};
    for (var i=0; i<arguments.length; i++){
      if (arguments[i]!=null){
        s[arguments[i]]=true;
      } else {
        var first=arguments[i+=1];
        var last=arguments[i+=1];
        for(var j=first; j<=last; j++) s[j]=true;
      }
    }
    return s;
  },

  cloneSet: function(s){
    var r = {};
    for (var key in s) r[key]=true;
    return r;
  },

  refSet: function(s){
    rtl.hideProp(s,'$shared',true);
    return s;
  },

  includeSet: function(s,enumvalue){
    if (s.$shared) s = rtl.cloneSet(s);
    s[enumvalue] = true;
    return s;
  },

  excludeSet: function(s,enumvalue){
    if (s.$shared) s = rtl.cloneSet(s);
    delete s[enumvalue];
    return s;
  },

  diffSet: function(s,t){
    var r = {};
    for (var key in s) if (!t[key]) r[key]=true;
    return r;
  },

  unionSet: function(s,t){
    var r = {};
    for (var key in s) r[key]=true;
    for (var key in t) r[key]=true;
    return r;
  },

  intersectSet: function(s,t){
    var r = {};
    for (var key in s) if (t[key]) r[key]=true;
    return r;
  },

  symDiffSet: function(s,t){
    var r = {};
    for (var key in s) if (!t[key]) r[key]=true;
    for (var key in t) if (!s[key]) r[key]=true;
    return r;
  },

  eqSet: function(s,t){
    for (var key in s) if (!t[key]) return false;
    for (var key in t) if (!s[key]) return false;
    return true;
  },

  neSet: function(s,t){
    return !rtl.eqSet(s,t);
  },

  leSet: function(s,t){
    for (var key in s) if (!t[key]) return false;
    return true;
  },

  geSet: function(s,t){
    for (var key in t) if (!s[key]) return false;
    return true;
  },

  strSetLength: function(s,newlen){
    var oldlen = s.length;
    if (oldlen > newlen){
      return s.substring(0,newlen);
    } else if (s.repeat){
      // Note: repeat needs ECMAScript6!
      return s+' '.repeat(newlen-oldlen);
    } else {
       while (oldlen<newlen){
         s+=' ';
         oldlen++;
       };
       return s;
    }
  },

  spaceLeft: function(s,width){
    var l=s.length;
    if (l>=width) return s;
    if (s.repeat){
      // Note: repeat needs ECMAScript6!
      return ' '.repeat(width-l) + s;
    } else {
      while (l<width){
        s=' '+s;
        l++;
      };
      return s;
    };
  },

  floatToStr: function(d,w,p){
    // input 1-3 arguments: double, width, precision
    if (arguments.length>2){
      return rtl.spaceLeft(d.toFixed(p),w);
    } else {
	  // exponent width
	  var pad = "";
	  var ad = Math.abs(d);
	  if (((ad>1) && (ad<1.0e+10)) ||  ((ad>1.e-10) && (ad<1))) {
		pad='00';
	  } else if ((ad>1) && (ad<1.0e+100) || (ad<1.e-10)) {
		pad='0';
      }  	
	  if (arguments.length<2) {
	    w=24;		
      } else if (w<9) {
		w=9;
      }		  
      var p = w-8;
      var s=(d>0 ? " " : "" ) + d.toExponential(p);
      s=s.replace(/e(.)/,'E$1'+pad);
      return rtl.spaceLeft(s,w);
    }
  },

  valEnum: function(s, enumType, setCodeFn){
    s = s.toLowerCase();
    for (var key in enumType){
      if((typeof(key)==='string') && (key.toLowerCase()===s)){
        setCodeFn(0);
        return enumType[key];
      }
    }
    setCodeFn(1);
    return 0;
  },

  lw: function(l){
    // fix longword bitwise operation
    return l<0?l+0x100000000:l;
  },

  and: function(a,b){
    var hi = 0x80000000;
    var low = 0x7fffffff;
    var h = (a / hi) & (b / hi);
    var l = (a & low) & (b & low);
    return h*hi + l;
  },

  or: function(a,b){
    var hi = 0x80000000;
    var low = 0x7fffffff;
    var h = (a / hi) | (b / hi);
    var l = (a & low) | (b & low);
    return h*hi + l;
  },

  xor: function(a,b){
    var hi = 0x80000000;
    var low = 0x7fffffff;
    var h = (a / hi) ^ (b / hi);
    var l = (a & low) ^ (b & low);
    return h*hi + l;
  },

  shr: function(a,b){
    if (a<0) a += rtl.hiInt;
    if (a<0x80000000) return a >> b;
    if (b<=0) return a;
    if (b>54) return 0;
    return Math.floor(a / Math.pow(2,b));
  },

  shl: function(a,b){
    if (a<0) a += rtl.hiInt;
    if (b<=0) return a;
    if (b>54) return 0;
    var r = a * Math.pow(2,b);
    if (r <= rtl.hiInt) return r;
    return r % rtl.hiInt;
  },

  initRTTI: function(){
    if (rtl.debug_rtti) rtl.debug('initRTTI');

    // base types
    rtl.tTypeInfo = { name: "tTypeInfo", kind: 0, $module: null, attr: null };
    function newBaseTI(name,kind,ancestor){
      if (!ancestor) ancestor = rtl.tTypeInfo;
      if (rtl.debug_rtti) rtl.debug('initRTTI.newBaseTI "'+name+'" '+kind+' ("'+ancestor.name+'")');
      var t = Object.create(ancestor);
      t.name = name;
      t.kind = kind;
      rtl[name] = t;
      return t;
    };
    function newBaseInt(name,minvalue,maxvalue,ordtype){
      var t = newBaseTI(name,1 /* tkInteger */,rtl.tTypeInfoInteger);
      t.minvalue = minvalue;
      t.maxvalue = maxvalue;
      t.ordtype = ordtype;
      return t;
    };
    newBaseTI("tTypeInfoInteger",1 /* tkInteger */);
    newBaseInt("shortint",-0x80,0x7f,0);
    newBaseInt("byte",0,0xff,1);
    newBaseInt("smallint",-0x8000,0x7fff,2);
    newBaseInt("word",0,0xffff,3);
    newBaseInt("longint",-0x80000000,0x7fffffff,4);
    newBaseInt("longword",0,0xffffffff,5);
    newBaseInt("nativeint",-0x10000000000000,0xfffffffffffff,6);
    newBaseInt("nativeuint",0,0xfffffffffffff,7);
    newBaseInt("char",0,65535,3 /* word */).kind=2 /* tkChar */;
    newBaseTI("string",3 /* tkString */);
    newBaseTI("tTypeInfoEnum",4 /* tkEnumeration */,rtl.tTypeInfoInteger);
    newBaseTI("tTypeInfoSet",5 /* tkSet */);
    newBaseTI("double",6 /* tkDouble */);
    newBaseTI("boolean",7 /* tkBool */);
    newBaseTI("tTypeInfoProcVar",8 /* tkProcVar */);
    newBaseTI("tTypeInfoMethodVar",9 /* tkMethod */,rtl.tTypeInfoProcVar);
    newBaseTI("tTypeInfoArray",10 /* tkArray */);
    newBaseTI("tTypeInfoDynArray",11 /* tkDynArray */);
    newBaseTI("tTypeInfoPointer",15 /* tkPointer */);
    var t = newBaseTI("pointer",15 /* tkPointer */,rtl.tTypeInfoPointer);
    t.reftype = null;
    newBaseTI("jsvalue",16 /* tkJSValue */);
    newBaseTI("tTypeInfoRefToProcVar",17 /* tkRefToProcVar */,rtl.tTypeInfoProcVar);

    // member kinds
    rtl.tTypeMember = { attr: null };
    function newMember(name,kind){
      var m = Object.create(rtl.tTypeMember);
      m.name = name;
      m.kind = kind;
      rtl[name] = m;
    };
    newMember("tTypeMemberField",1); // tmkField
    newMember("tTypeMemberMethod",2); // tmkMethod
    newMember("tTypeMemberProperty",3); // tmkProperty

    // base object for storing members: a simple object
    rtl.tTypeMembers = {};

    // tTypeInfoStruct - base object for tTypeInfoClass, tTypeInfoRecord, tTypeInfoInterface
    var tis = newBaseTI("tTypeInfoStruct",0);
    tis.$addMember = function(name,ancestor,vis,options){
      if (rtl.debug_rtti){
        if (!rtl.hasString(name) || (name.charAt()==='$')) throw 'invalid member "'+name+'", this="'+this.name+'"';
        if (!rtl.is(ancestor,rtl.tTypeMember)) throw 'invalid ancestor "'+ancestor+':'+ancestor.name+'", "'+this.name+'.'+name+'"';
        if ((options!=undefined) && (typeof(options)!='object')) throw 'invalid options "'+options+'", "'+this.name+'.'+name+'"';
      };
      var t = Object.create(ancestor);
      t.name = name;
      this.members[name] = t;
      this.names.push(name);
      t.visibility = vis;
      if (rtl.isObject(options)){
        for (var key in options) if (options.hasOwnProperty(key)) t[key] = options[key];
      };
      return t;
    };
    tis.addField = function(name,type,vis,options){
      var t = this.$addMember(name,rtl.tTypeMemberField,vis?vis:2,options);
      if (rtl.debug_rtti){
        if (!rtl.is(type,rtl.tTypeInfo)) throw 'invalid type "'+type+'", "'+this.name+'.'+name+'"';
      };
      t.typeinfo = type;
      this.fields.push(name);
      return t;
    };
    tis.addFields = function(){
      var i=0;
      while(i<arguments.length){
        var name = arguments[i++];
        var type = arguments[i++];
        if ((i<arguments.length) && (typeof(arguments[i])==='object')){
          this.addField(name,type,arguments[i++]);
        } else {
          this.addField(name,type);
        };
      };
    };
    tis.addMethod = function(name,methodkind,params,vis,result,flags,options){
      var t = this.$addMember(name,rtl.tTypeMemberMethod,vis?vis:2,options);
      t.methodkind = methodkind;
      t.procsig = rtl.newTIProcSig(params,result,flags);
      this.methods.push(name);
      return t;
    };
    tis.addProperty = function(name,flags,result,getter,setter,vis,options){
      var t = this.$addMember(name,rtl.tTypeMemberProperty,vis?vis:4,options);
      t.flags = flags;
      t.typeinfo = result;
      t.getter = getter;
      t.setter = setter;
      // Note: in options: params, stored, defaultvalue
      t.params = rtl.isArray(t.params) ? rtl.newTIParams(t.params) : null;
      this.properties.push(name);
      if (!rtl.isString(t.stored)) t.stored = "";
      return t;
    };
    tis.getField = function(index){
      return this.members[this.fields[index]];
    };
    tis.getMethod = function(index){
      return this.members[this.methods[index]];
    };
    tis.getProperty = function(index){
      return this.members[this.properties[index]];
    };

    newBaseTI("tTypeInfoRecord",12 /* tkRecord */,rtl.tTypeInfoStruct);
    newBaseTI("tTypeInfoClass",13 /* tkClass */,rtl.tTypeInfoStruct);
    newBaseTI("tTypeInfoClassRef",14 /* tkClassRef */);
    newBaseTI("tTypeInfoInterface",18 /* tkInterface */,rtl.tTypeInfoStruct);
    newBaseTI("tTypeInfoHelper",19 /* tkHelper */,rtl.tTypeInfoStruct);
    newBaseTI("tTypeInfoExtClass",20 /* tkExtClass */,rtl.tTypeInfoClass);
  },

  tSectionRTTI: {
    $module: null,
    $inherited: function(name,ancestor,o){
      if (rtl.debug_rtti){
        rtl.debug('tSectionRTTI.newTI "'+(this.$module?this.$module.$name:"(no module)")
          +'"."'+name+'" ('+ancestor.name+') '+(o?'init':'forward'));
      };
      var t = this[name];
      if (t){
        if (!t.$forward) throw 'duplicate type "'+name+'"';
        if (!ancestor.isPrototypeOf(t)) throw 'typeinfo ancestor mismatch "'+name+'" ancestor="'+ancestor.name+'" t.name="'+t.name+'"';
      } else {
        t = Object.create(ancestor);
        t.name = name;
        t.$module = this.$module;
        this[name] = t;
      }
      if (o){
        delete t.$forward;
        for (var key in o) if (o.hasOwnProperty(key)) t[key]=o[key];
      } else {
        t.$forward = true;
      }
      return t;
    },
    $Scope: function(name,ancestor,o){
      var t=this.$inherited(name,ancestor,o);
      t.members = {};
      t.names = [];
      t.fields = [];
      t.methods = [];
      t.properties = [];
      return t;
    },
    $TI: function(name,kind,o){ var t=this.$inherited(name,rtl.tTypeInfo,o); t.kind = kind; return t; },
    $Int: function(name,o){ return this.$inherited(name,rtl.tTypeInfoInteger,o); },
    $Enum: function(name,o){ return this.$inherited(name,rtl.tTypeInfoEnum,o); },
    $Set: function(name,o){ return this.$inherited(name,rtl.tTypeInfoSet,o); },
    $StaticArray: function(name,o){ return this.$inherited(name,rtl.tTypeInfoArray,o); },
    $DynArray: function(name,o){ return this.$inherited(name,rtl.tTypeInfoDynArray,o); },
    $ProcVar: function(name,o){ return this.$inherited(name,rtl.tTypeInfoProcVar,o); },
    $RefToProcVar: function(name,o){ return this.$inherited(name,rtl.tTypeInfoRefToProcVar,o); },
    $MethodVar: function(name,o){ return this.$inherited(name,rtl.tTypeInfoMethodVar,o); },
    $Record: function(name,o){ return this.$Scope(name,rtl.tTypeInfoRecord,o); },
    $Class: function(name,o){ return this.$Scope(name,rtl.tTypeInfoClass,o); },
    $ClassRef: function(name,o){ return this.$inherited(name,rtl.tTypeInfoClassRef,o); },
    $Pointer: function(name,o){ return this.$inherited(name,rtl.tTypeInfoPointer,o); },
    $Interface: function(name,o){ return this.$Scope(name,rtl.tTypeInfoInterface,o); },
    $Helper: function(name,o){ return this.$Scope(name,rtl.tTypeInfoHelper,o); },
    $ExtClass: function(name,o){ return this.$Scope(name,rtl.tTypeInfoExtClass,o); }
  },

  newTIParam: function(param){
    // param is an array, 0=name, 1=type, 2=optional flags
    var t = {
      name: param[0],
      typeinfo: param[1],
      flags: (rtl.isNumber(param[2]) ? param[2] : 0)
    };
    return t;
  },

  newTIParams: function(list){
    // list: optional array of [paramname,typeinfo,optional flags]
    var params = [];
    if (rtl.isArray(list)){
      for (var i=0; i<list.length; i++) params.push(rtl.newTIParam(list[i]));
    };
    return params;
  },

  newTIProcSig: function(params,result,flags){
    var s = {
      params: rtl.newTIParams(params),
      resulttype: result?result:null,
      flags: flags?flags:0
    };
    return s;
  },

  addResource: function(aRes){
    rtl.$res[aRes.name]=aRes;
  },

  getResource: function(aName){
    var res = rtl.$res[aName];
    if (res !== undefined) {
      return res;
    } else {
      return null;
    }
  },

  getResourceList: function(){
    return Object.keys(rtl.$res);
  }
}

rtl.module("System",[],function () {
  "use strict";
  var $mod = this;
  rtl.createClass(this,"TObject",null,function () {
    this.$init = function () {
    };
    this.$final = function () {
    };
    this.Create = function () {
      return this;
    };
    this.AfterConstruction = function () {
    };
    this.BeforeDestruction = function () {
    };
  });
  this.Random = function (Range) {
    return Math.floor(Math.random()*Range);
  };
  $mod.$init = function () {
    rtl.exitcode = 0;
  };
});
rtl.module("System.Classes",["System"],function () {
  "use strict";
  var $mod = this;
  this.TShiftState$a = {"0": "ssShift", ssShift: 0, "1": "ssAlt", ssAlt: 1, "2": "ssCtrl", ssCtrl: 2};
  rtl.createClass(this,"TComponent",pas.System.TObject,function () {
    this.$init = function () {
      pas.System.TObject.$init.call(this);
      this.FList = [];
      this.FTag = 0;
      this.Name = "";
    };
    this.$final = function () {
      this.FList = undefined;
      pas.System.TObject.$final.call(this);
    };
    this.SetTag = function (v) {
      this.FTag = v;
    };
    this.Gone = function () {
    };
    this.Create$1 = function (AOwner) {
      var n = 0;
      if (AOwner !== null) {
        n = rtl.length(AOwner.FList);
        AOwner.FList = rtl.arraySetLength(AOwner.FList,null,n + 1);
        AOwner.FList[n] = this;
      };
      return this;
    };
    this.Free$1 = function () {
      this.Gone();
    };
    this.FindComponent = function (AName) {
      var Result = null;
      var i = 0;
      var a = "";
      var b = "";
      for (var $l = 0, $end = rtl.length(this.FList) - 1; $l <= $end; $l++) {
        i = $l;
        a = this.FList[i].Name;
        b = AName;
        a = a.toLowerCase(); b = b.toLowerCase();
        if (a === b) return this.FList[i];
      };
      Result = null;
      return Result;
    };
  });
});
rtl.module("Winapi.Windows",["System"],function () {
  "use strict";
  var $mod = this;
  rtl.recNewT(this,"TRect",function () {
    this.Left = 0;
    this.Top = 0;
    this.Right = 0;
    this.Bottom = 0;
    this.$eq = function (b) {
      return (this.Left === b.Left) && (this.Top === b.Top) && (this.Right === b.Right) && (this.Bottom === b.Bottom);
    };
    this.$assign = function (s) {
      this.Left = s.Left;
      this.Top = s.Top;
      this.Right = s.Right;
      this.Bottom = s.Bottom;
      return this;
    };
    this.IntersectsWith = function (R) {
      var Result = false;
      Result = (this.Left < R.Right) && (this.Right > R.Left) && (this.Top < R.Bottom) && (this.Bottom > R.Top);
      return Result;
    };
  });
});
rtl.module("Vcl.Graphics",["System"],function () {
  "use strict";
  var $mod = this;
  this.clRed = 0xFF;
  this.clLime = 0xFF00;
  this.clWhite = 0xFFFFFF;
  this.TFontStyle = {"0": "fsBold", fsBold: 0, "1": "fsItalic", fsItalic: 1, "2": "fsUnderline", fsUnderline: 2, "3": "fsStrikeOut", fsStrikeOut: 3};
  rtl.createClass(this,"TFont",pas.System.TObject,function () {
    this.$init = function () {
      pas.System.TObject.$init.call(this);
      this.H = undefined;
    };
    this.SetSize = function (v) {
      VCL.fontSize(this.H, v);
    };
    this.SetColor = function (v) {
      VCL.set(this.H, 'fontColor', v);
    };
    this.SetStyle = function (v) {
      var b = false;
      b = $mod.TFontStyle.fsBold in v;
      VCL.set(this.H, 'bold', b);
    };
  });
  rtl.createClass(this,"TPicture",pas.System.TObject,function () {
    this.$init = function () {
      pas.System.TObject.$init.call(this);
      this.H = undefined;
    };
    this.LoadFromFile = function (f) {
      VCL.load(this.H, f);
    };
  });
});
rtl.module("Vcl.Controls",["System","System.Classes","Winapi.Windows","Vcl.Graphics"],function () {
  "use strict";
  var $mod = this;
  this.TMouseButton = {"0": "mbLeft", mbLeft: 0, "1": "mbRight", mbRight: 1, "2": "mbMiddle", mbMiddle: 2};
  this.TTextLayout = {"0": "tlTop", tlTop: 0, "1": "tlCenter", tlCenter: 1, "2": "tlBottom", tlBottom: 2};
  this.TAlignment = {"0": "taLeftJustify", taLeftJustify: 0, "1": "taRightJustify", taRightJustify: 1, "2": "taCenter", taCenter: 2};
  rtl.createClass(this,"TControl",pas["System.Classes"].TComponent,function () {
    this.$init = function () {
      pas["System.Classes"].TComponent.$init.call(this);
      this.FParent = null;
      this.H = undefined;
      this.Font = null;
      this.OnClick = null;
      this.OnMouseDown = null;
      this.OnMouseUp = null;
    };
    this.$final = function () {
      this.FParent = undefined;
      this.Font = undefined;
      this.OnClick = undefined;
      this.OnMouseDown = undefined;
      this.OnMouseUp = undefined;
      pas["System.Classes"].TComponent.$final.call(this);
    };
    this.GetI = function (k) {
      var Result = 0;
      return this.H[k];
      return Result;
    };
    this.Put = function (k, v) {
      VCL.set(this.H, k, v);
    };
    this.GetLeft = function () {
      var Result = 0;
      Result = this.GetI("x");
      return Result;
    };
    this.SetLeft = function (v) {
      this.Put("x",v);
    };
    this.GetTop = function () {
      var Result = 0;
      Result = this.GetI("y");
      return Result;
    };
    this.SetTop = function (v) {
      this.Put("y",v);
    };
    this.GetWidth = function () {
      var Result = 0;
      Result = this.GetI("w");
      return Result;
    };
    this.SetWidth = function (v) {
      this.Put("w",v);
    };
    this.GetHeight = function () {
      var Result = 0;
      Result = this.GetI("h");
      return Result;
    };
    this.SetHeight = function (v) {
      this.Put("h",v);
    };
    this.SetVisible = function (v) {
      this.Put("visible",v);
    };
    this.SetColor = function (v) {
      this.Put("color",v);
    };
    this.SetCaption = function (v) {
      VCL.set(this.H, 'text', v);
    };
    this.SetParent = function (v) {
      this.FParent = v;
      VCL.parent(this.H, v.H);
    };
    this.SetParentBackground = function (v) {
    };
    this.GetBounds = function () {
      var Result = pas["Winapi.Windows"].TRect.$new();
      Result.Left = this.GetLeft();
      Result.Top = this.GetTop();
      Result.Right = this.GetLeft() + this.GetWidth();
      Result.Bottom = this.GetTop() + this.GetHeight();
      return Result;
    };
    this.Gone = function () {
      VCL.remove(this.H);
    };
    this.Kind = function () {
      var Result = "";
      Result = "control";
      return Result;
    };
    this.Create$1 = function (AOwner) {
      var k = "";
      pas["System.Classes"].TComponent.Create$1.call(this,AOwner);
      k = this.$class.Kind();
      this.H = VCL.make(k, this);
      this.Font = pas["Vcl.Graphics"].TFont.$create("Create");
      this.Font.H = this.H;
      return this;
    };
    this.Show = function () {
      this.Put("visible",true);
    };
    this.Hide = function () {
      this.Put("visible",false);
    };
    this.Repaint = function () {
    };
    this.BringToFront = function () {
      VCL.front(this.H);
    };
  });
});
rtl.module("Vcl.Forms",["System","System.Classes","Vcl.Controls"],function () {
  "use strict";
  var $mod = this;
  rtl.createClass(this,"TForm",pas["Vcl.Controls"].TControl,function () {
    this.$init = function () {
      pas["Vcl.Controls"].TControl.$init.call(this);
      this.OnActivate = null;
      this.OnKeyPress = null;
    };
    this.$final = function () {
      this.OnActivate = undefined;
      this.OnKeyPress = undefined;
      pas["Vcl.Controls"].TControl.$final.call(this);
    };
    this.Kind = function () {
      var Result = "";
      Result = "form";
      return Result;
    };
  });
});
rtl.module("Vcl.ExtCtrls",["System","System.Classes","Vcl.Graphics","Vcl.Controls"],function () {
  "use strict";
  var $mod = this;
  rtl.createClass(this,"TImage",pas["Vcl.Controls"].TControl,function () {
    this.$init = function () {
      pas["Vcl.Controls"].TControl.$init.call(this);
      this.FPicture = null;
    };
    this.$final = function () {
      this.FPicture = undefined;
      pas["Vcl.Controls"].TControl.$final.call(this);
    };
    this.SetPicture = function (v) {
      if (v === null) VCL.set(this.H, 'pic', '');
    };
    this.SetStretch = function (v) {
      VCL.set(this.H, 'stretch', v);
    };
    this.SetProportional = function (v) {
      VCL.set(this.H, 'proportional', v);
    };
    this.SetTransparent = function (v) {
    };
    this.Kind = function () {
      var Result = "";
      Result = "image";
      return Result;
    };
    this.Create$1 = function (AOwner) {
      pas["Vcl.Controls"].TControl.Create$1.call(this,AOwner);
      this.FPicture = pas["Vcl.Graphics"].TPicture.$create("Create");
      this.FPicture.H = this.H;
      return this;
    };
  });
  rtl.createClass(this,"TPanel",pas["Vcl.Controls"].TControl,function () {
    this.Kind = function () {
      var Result = "";
      Result = "panel";
      return Result;
    };
  });
  rtl.createClass(this,"TTimer",pas["System.Classes"].TComponent,function () {
    this.$init = function () {
      pas["System.Classes"].TComponent.$init.call(this);
      this.FEnabled = false;
      this.FInterval = 0;
      this.OnTimer = null;
    };
    this.$final = function () {
      this.OnTimer = undefined;
      pas["System.Classes"].TComponent.$final.call(this);
    };
    this.SetEnabled = function (v) {
      if (v === this.FEnabled) return;
      this.FEnabled = v;
      VCL.timer(this);
    };
    this.SetInterval = function (v) {
      if (v === this.FInterval) return;
      this.FInterval = v;
      VCL.timer(this);
    };
    this.Gone = function () {
      this.SetEnabled(false);
    };
    this.Create$1 = function (AOwner) {
      pas["System.Classes"].TComponent.Create$1.call(this,AOwner);
      this.FInterval = 1000;
      this.FEnabled = true;
      VCL.timer(this);
      return this;
    };
  });
});
rtl.module("Vcl.StdCtrls",["System","System.Classes","Vcl.Controls"],function () {
  "use strict";
  var $mod = this;
  rtl.createClass(this,"TButton",pas["Vcl.Controls"].TControl,function () {
    this.Kind = function () {
      var Result = "";
      Result = "button";
      return Result;
    };
  });
  rtl.createClass(this,"TLabel",pas["Vcl.Controls"].TControl,function () {
    this.SetAutoSize = function (v) {
      VCL.set(this.H, 'autosize', v);
    };
    this.SetAlignment = function (v) {
      var c = false;
      c = v === pas["Vcl.Controls"].TAlignment.taCenter;
      VCL.set(this.H, 'center', c);
    };
    this.SetLayout = function (v) {
      var c = false;
      c = v === pas["Vcl.Controls"].TTextLayout.tlCenter;
      VCL.set(this.H, 'middle', c);
    };
    this.Kind = function () {
      var Result = "";
      Result = "label";
      return Result;
    };
  });
});
rtl.module("Vcl.ComCtrls",["System","System.Classes","Vcl.Controls"],function () {
  "use strict";
  var $mod = this;
  this.TProgressBarState = {"0": "pbsNormal", pbsNormal: 0, "1": "pbsError", pbsError: 1, "2": "pbsPaused", pbsPaused: 2};
  rtl.createClass(this,"TProgressBar",pas["Vcl.Controls"].TControl,function () {
    this.SetPosition = function (v) {
      VCL.set(this.H, 'position', v);
    };
    this.SetState = function (v) {
      var i = 0;
      i = v;
      VCL.set(this.H, 'state', i);
    };
    this.Kind = function () {
      var Result = "";
      Result = "progress";
      return Result;
    };
  });
  rtl.createClass(this,"TTabSheet",pas["Vcl.Controls"].TControl,function () {
    this.Kind = function () {
      var Result = "";
      Result = "sheet";
      return Result;
    };
  });
  rtl.createClass(this,"TPageControl",pas["Vcl.Controls"].TControl,function () {
    this.SetActivePage = function (v) {
      VCL.page(this.H, v.H);
    };
    this.Kind = function () {
      var Result = "";
      Result = "pages";
      return Result;
    };
  });
});
rtl.module("System.SysUtils",["System"],function () {
  "use strict";
  var $mod = this;
  this.IntToStr = function (v) {
    var Result = "";
    return String(v);
    return Result;
  };
  this.StrToInt = function (s) {
    var Result = 0;
    return Number(s);
    return Result;
  };
  this.Randomize = function () {
  };
});
rtl.module("SpaceInvaders_u",["System","Winapi.Windows","System.SysUtils","System.Classes","Vcl.Graphics","Vcl.Controls","Vcl.Forms","Vcl.StdCtrls","Vcl.ExtCtrls","Vcl.ComCtrls"],function () {
  "use strict";
  var $mod = this;
  rtl.createClass(this,"TForm1",pas["Vcl.Forms"].TForm,function () {
    this.arrAliens$a$clone = function (a) {
      var b = [];
      b.length = 6;
      for (var c = 0; c < 6; c++) b[c] = a[c].slice(0);
      return b;
    };
    this.arraliensHealth$a$clone = function (a) {
      var b = [];
      b.length = 6;
      for (var c = 0; c < 6; c++) b[c] = a[c].slice(0);
      return b;
    };
    this.arraliensalive$a$clone = function (a) {
      var b = [];
      b.length = 6;
      for (var c = 0; c < 6; c++) b[c] = a[c].slice(0);
      return b;
    };
    this.$init = function () {
      pas["Vcl.Forms"].TForm.$init.call(this);
      this.PcGame = null;
      this.imgWc = null;
      this.tsWc = null;
      this.Panel1 = null;
      this.Button1 = null;
      this.tsDifficulty = null;
      this.Image1 = null;
      this.imge = null;
      this.imgm = null;
      this.imgh = null;
      this.tsgame = null;
      this.lbleasy = null;
      this.lblmedium = null;
      this.lblhard = null;
      this.pnlgame = null;
      this.imgplayer = null;
      this.imgbullet = null;
      this.Panel2 = null;
      this.Label1 = null;
      this.Label2 = null;
      this.Label3 = null;
      this.lblscore = null;
      this.Label5 = null;
      this.imgheart1 = null;
      this.imgheart2 = null;
      this.imgheart3 = null;
      this.tmrmoveAliens = null;
      this.imgghost = null;
      this.tmrshoot = null;
      this.tmrplayerbulletmovement = null;
      this.tmrBulletkills = null;
      this.tmrAlienHit = null;
      this.tmrExplosion = null;
      this.tmrAlienShoot = null;
      this.tmrmovealienbullets = null;
      this.Image2 = null;
      this.tmrPowerups = null;
      this.img1 = null;
      this.tmrdespawnPowerup = null;
      this.lbl1 = null;
      this.imgboss = null;
      this.pbmainhealth = null;
      this.img2 = null;
      this.imgplayerhb1 = null;
      this.imgplayerhb2 = null;
      this.tmrHits = null;
      this.imgBossLefthb2 = null;
      this.imgbossLefthb1 = null;
      this.imgBossRighthb2 = null;
      this.imgbossRighthb1 = null;
      this.imgbossMain2 = null;
      this.imgbossMain1 = null;
      this.imgbossMain4 = null;
      this.imgbossMain5 = null;
      this.imgbossMain3 = null;
      this.tmrBossMove = null;
      this.lblBoss = null;
      this.pblefthealth = null;
      this.pbrighthealth = null;
      this.tmrBossHit = null;
      this.tmrprogresshideLeft = null;
      this.tmrprogresshideright = null;
      this.img3 = null;
      this.tmrBossSpecialattack = null;
      this.tmrMoveBossGoons = null;
      this.tmrBossGoonKills = null;
      this.tmrGoonsHIt = null;
      this.tmrGoonsKill = null;
      this.tmrMoveGoonBullets = null;
      this.tmrkillgoonbullets = null;
      this.igamedifficulty = 0;
      this.ibulletCount = 0;
      this.arrAliens = rtl.arraySetLength(null,null,6,8);
      this.arraliensHealth = rtl.arraySetLength(null,0,6,8);
      this.arraliensalive = rtl.arraySetLength(null,false,6,8);
      this.arraliensLEFT = rtl.arraySetLength(null,0,6);
      this.arraliensRIGHT = rtl.arraySetLength(null,0,6);
      this.arraliensBottom = rtl.arraySetLength(null,0,8);
      this.imgpowerup = null;
      this.arrdirections = rtl.arraySetLength(null,"",6);
      this.arrplayerbullets = rtl.arraySetLength(null,null,15);
      this.bcooldown = false;
      this.iBottomRow = 0;
      this.ibulletID = 0;
      this.bboss = false;
      this.ikillbullet = 0;
      this.iexplosion = 0;
      this.arraliensbullets = rtl.arraySetLength(null,null,100);
      this.ialienbulletcount = 0;
      this.ikillalienbullet = 0;
      this.iplayerHealth = 0;
      this.pnlendgame = null;
      this.lblendgame1 = null;
      this.lblendgame2 = null;
      this.btnendgame = null;
      this.ialiensalive = 0;
      this.iscore = 0;
      this.shbossdirection = "";
      this.svbossdirection = "";
      this.ibossLefthealth = 0;
      this.ibossRightHealth = 0;
      this.ibossMainHealth = 0;
      this.sExplosion = "";
      this.arrbossgoons = rtl.arraySetLength(null,null,15);
      this.arrbossGoonsType = rtl.arraySetLength(null,"",15);
      this.arrbossGoonsSpeed = rtl.arraySetLength(null,0,15);
      this.arrbossGoonsHealth = rtl.arraySetLength(null,0,15);
      this.arrbossGoonsTimers = rtl.arraySetLength(null,null,15);
      this.arrGoonxdirections = rtl.arraySetLength(null,"",15);
      this.arrgoonydirections = rtl.arraySetLength(null,"",15);
      this.arrGoonbullets = rtl.arraySetLength(null,null,500);
      this.iGoonAmount = 0;
      this.iGoonBullets = 0;
      this.ikillgoon = 0;
      this.ikillgoonbullet = 0;
    };
    this.$final = function () {
      this.PcGame = undefined;
      this.imgWc = undefined;
      this.tsWc = undefined;
      this.Panel1 = undefined;
      this.Button1 = undefined;
      this.tsDifficulty = undefined;
      this.Image1 = undefined;
      this.imge = undefined;
      this.imgm = undefined;
      this.imgh = undefined;
      this.tsgame = undefined;
      this.lbleasy = undefined;
      this.lblmedium = undefined;
      this.lblhard = undefined;
      this.pnlgame = undefined;
      this.imgplayer = undefined;
      this.imgbullet = undefined;
      this.Panel2 = undefined;
      this.Label1 = undefined;
      this.Label2 = undefined;
      this.Label3 = undefined;
      this.lblscore = undefined;
      this.Label5 = undefined;
      this.imgheart1 = undefined;
      this.imgheart2 = undefined;
      this.imgheart3 = undefined;
      this.tmrmoveAliens = undefined;
      this.imgghost = undefined;
      this.tmrshoot = undefined;
      this.tmrplayerbulletmovement = undefined;
      this.tmrBulletkills = undefined;
      this.tmrAlienHit = undefined;
      this.tmrExplosion = undefined;
      this.tmrAlienShoot = undefined;
      this.tmrmovealienbullets = undefined;
      this.Image2 = undefined;
      this.tmrPowerups = undefined;
      this.img1 = undefined;
      this.tmrdespawnPowerup = undefined;
      this.lbl1 = undefined;
      this.imgboss = undefined;
      this.pbmainhealth = undefined;
      this.img2 = undefined;
      this.imgplayerhb1 = undefined;
      this.imgplayerhb2 = undefined;
      this.tmrHits = undefined;
      this.imgBossLefthb2 = undefined;
      this.imgbossLefthb1 = undefined;
      this.imgBossRighthb2 = undefined;
      this.imgbossRighthb1 = undefined;
      this.imgbossMain2 = undefined;
      this.imgbossMain1 = undefined;
      this.imgbossMain4 = undefined;
      this.imgbossMain5 = undefined;
      this.imgbossMain3 = undefined;
      this.tmrBossMove = undefined;
      this.lblBoss = undefined;
      this.pblefthealth = undefined;
      this.pbrighthealth = undefined;
      this.tmrBossHit = undefined;
      this.tmrprogresshideLeft = undefined;
      this.tmrprogresshideright = undefined;
      this.img3 = undefined;
      this.tmrBossSpecialattack = undefined;
      this.tmrMoveBossGoons = undefined;
      this.tmrBossGoonKills = undefined;
      this.tmrGoonsHIt = undefined;
      this.tmrGoonsKill = undefined;
      this.tmrMoveGoonBullets = undefined;
      this.tmrkillgoonbullets = undefined;
      this.arrAliens = undefined;
      this.arraliensHealth = undefined;
      this.arraliensalive = undefined;
      this.arraliensLEFT = undefined;
      this.arraliensRIGHT = undefined;
      this.arraliensBottom = undefined;
      this.imgpowerup = undefined;
      this.arrdirections = undefined;
      this.arrplayerbullets = undefined;
      this.arraliensbullets = undefined;
      this.pnlendgame = undefined;
      this.lblendgame1 = undefined;
      this.lblendgame2 = undefined;
      this.btnendgame = undefined;
      this.arrbossgoons = undefined;
      this.arrbossGoonsType = undefined;
      this.arrbossGoonsSpeed = undefined;
      this.arrbossGoonsHealth = undefined;
      this.arrbossGoonsTimers = undefined;
      this.arrGoonxdirections = undefined;
      this.arrgoonydirections = undefined;
      this.arrGoonbullets = undefined;
      pas["Vcl.Forms"].TForm.$final.call(this);
    };
    this.Button1Click = function (Sender) {
      this.PcGame.SetActivePage(this.tsDifficulty);
    };
    this.lbleasyClick = function (Sender) {
      this.PcGame.SetActivePage(this.tsgame);
      this.StartBossFight();
    };
    this.lblmediumClick = function (Sender) {
      this.PcGame.SetActivePage(this.tsgame);
      this.Loadinvaders(2);
      this.tmrmoveAliens.SetEnabled(true);
    };
    this.imghClick = function (Sender) {
      this.PcGame.SetActivePage(this.tsgame);
      this.Loadinvaders(3);
      this.tmrmoveAliens.SetEnabled(true);
    };
    this.FormActivate = function (Sender) {
      var i = 0;
      this.ikillgoonbullet = 0;
      this.iGoonBullets = 0;
      this.iGoonAmount = 0;
      this.imgbullet.BringToFront();
      this.sExplosion = "";
      this.ibossLefthealth = 33;
      this.ibossRightHealth = 33;
      this.ibossMainHealth = 100;
      this.lblBoss.BringToFront();
      this.shbossdirection = "R";
      this.svbossdirection = "U";
      this.ialiensalive = 48;
      this.bboss = false;
      pas["System.SysUtils"].Randomize();
      this.iscore = 0;
      this.bcooldown = false;
      this.ialienbulletcount = 0;
      this.iexplosion = 0;
      this.ikillbullet = 0;
      this.ibulletCount = 0;
      this.iplayerHealth = 3;
      for (i = 1; i <= 6; i++) {
        this.arraliensLEFT[i - 1] = 1;
        this.arraliensRIGHT[i - 1] = 8;
        this.arrdirections[i - 1] = "R";
      };
      this.PcGame.SetActivePage(this.tsWc);
    };
    this.tmrmoveAliensTimer = function (Sender) {
      var i = 0;
      var k = 0;
      var bgodown = false;
      bgodown = false;
      for (var $l = 1, $end = this.igamedifficulty * 2; $l <= $end; $l++) {
        i = $l;
        if (this.arrAliens[i - 1][this.arraliensLEFT[i - 1] - 1].GetLeft() < 10) {
          if (i === this.iBottomRow) bgodown = true;
          this.arrdirections[i - 1] = "R";
        };
        if (this.arrAliens[i - 1][this.arraliensRIGHT[i - 1] - 1].GetLeft() > 445) {
          if (i === this.iBottomRow) bgodown = true;
          this.arrdirections[i - 1] = "L";
        };
        for (k = 1; k <= 8; k++) {
          if (this.arraliensalive[i - 1][k - 1] === true) {
            this.arrAliens[i - 1][k - 1].Repaint();
            if (this.arrdirections[i - 1] === "L") this.arrAliens[i - 1][k - 1].SetLeft(this.arrAliens[i - 1][k - 1].GetLeft() - 1);
            if (this.arrdirections[i - 1] === "R") this.arrAliens[i - 1][k - 1].SetLeft(this.arrAliens[i - 1][k - 1].GetLeft() + 1);
          };
        };
      };
      if (bgodown === true) {
        for (var $l1 = 1, $end1 = this.igamedifficulty * 2; $l1 <= $end1; $l1++) {
          i = $l1;
          for (k = 1; k <= 8; k++) {
            if (this.arraliensalive[i - 1][k - 1] === true) this.arrAliens[i - 1][k - 1].SetTop(this.arrAliens[i - 1][k - 1].GetTop() + 20);
          };
        };
      };
    };
    this.pnlgameMouseDown = function (Sender, Button, Shift, X, Y) {
      this.tmrshoot.SetEnabled(true);
    };
    this.pnlgameMouseUp = function (Sender, Button, Shift, X, Y) {
      this.tmrshoot.SetEnabled(false);
    };
    this.tmrshootTimer = function (Sender) {
      this.ibulletCount += 1;
      this.ibulletID += 1;
      this.arrplayerbullets[this.ibulletCount - 1] = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[$mod.Form1]);
      var $with = this.arrplayerbullets[this.ibulletCount - 1];
      $with.SetParent(this.pnlgame);
      $with.Name = "imgbullet" + pas["System.SysUtils"].IntToStr(this.ibulletID);
      $with.FPicture.LoadFromFile("Lazer.png");
      $with.SetLeft(Math.round(this.imgplayer.GetLeft() + (this.imgplayer.GetWidth() / 2)) - 10);
      $with.SetTop(this.imgplayer.GetTop() - 25);
      $with.SetStretch(true);
      $with.SetHeight(30);
      $with.SetWidth(20);
      $with.SetTransparent(true);
      $with.SetTag(this.ibulletCount);
      this.tmrplayerbulletmovement.SetEnabled(true);
    };
    this.FormKeyPress = function (Sender, Key) {
      var $tmp = Key.get();
      if (($tmp === "a") || ($tmp === "A")) {
        if (this.imgplayer.GetLeft() > 10) {
          this.imgplayer.SetLeft(this.imgplayer.GetLeft() - 5);
          this.imgplayerhb1.SetLeft(this.imgplayerhb1.GetLeft() - 5);
          this.imgplayerhb2.SetLeft(this.imgplayerhb2.GetLeft() - 5);
        };
      } else if (($tmp === "d") || ($tmp === "D")) {
        if (this.imgplayer.GetLeft() < 430) {
          this.imgplayer.SetLeft(this.imgplayer.GetLeft() + 5);
          this.imgplayerhb1.SetLeft(this.imgplayerhb1.GetLeft() + 5);
          this.imgplayerhb2.SetLeft(this.imgplayerhb2.GetLeft() + 5);
        };
      };
    };
    this.tmrplayerbulletmovementTimer = function (Sender) {
      var i = 0;
      var imgbullet = null;
      if (this.ibulletCount !== 0) {
        for (var $l = 1, $end = this.ibulletCount; $l <= $end; $l++) {
          i = $l;
          imgbullet = this.arrplayerbullets[i - 1];
          imgbullet.SetTop(imgbullet.GetTop() - 4);
          imgbullet.Repaint();
          if (imgbullet.GetTop() < 40) {
            this.ikillbullet = i;
          };
        };
      };
    };
    this.pnlgameClick = function (Sender) {
      this.tmrshoot.SetEnabled(true);
    };
    this.tmrBulletkillsTimer = function (Sender) {
      var k = 0;
      if (this.ikillbullet !== 0) {
        this.arrplayerbullets[this.ikillbullet - 1].Free$1();
        for (var $l = this.ikillbullet, $end = this.ibulletCount - 1; $l <= $end; $l++) {
          k = $l;
          this.arrplayerbullets[k - 1] = this.arrplayerbullets[(k + 1) - 1];
        };
        this.ibulletCount -= 1;
        this.ikillbullet = 0;
      };
      if (this.ikillalienbullet !== 0) {
        this.arraliensbullets[this.ikillalienbullet - 1].Free$1();
        for (var $l1 = this.ikillalienbullet, $end1 = this.ialienbulletcount - 1; $l1 <= $end1; $l1++) {
          k = $l1;
          this.arraliensbullets[k - 1] = this.arraliensbullets[(k + 1) - 1];
        };
        this.ialienbulletcount -= 1;
        this.ikillalienbullet = 0;
      };
      if (this.ikillgoonbullet !== 0) {
        this.arrGoonbullets[this.ikillgoonbullet - 1].Free$1();
        for (var $l2 = this.ikillgoonbullet, $end2 = this.iGoonBullets - 1; $l2 <= $end2; $l2++) {
          k = $l2;
          this.arrGoonbullets[k - 1] = this.arrGoonbullets[(k + 1) - 1];
        };
        this.iGoonBullets -= 1;
        this.ikillgoonbullet = 0;
      };
    };
    this.tmrAlienHitTimer = function (Sender) {
      var i = 0;
      var k = 0;
      var l = 0;
      var recCurrentBullet = pas["Winapi.Windows"].TRect.$new();
      var recCurrentAlien = pas["Winapi.Windows"].TRect.$new();
      for (var $l = 1, $end = this.igamedifficulty * 2; $l <= $end; $l++) {
        i = $l;
        for (k = 1; k <= 8; k++) {
          recCurrentAlien.$assign(this.arrAliens[i - 1][k - 1].GetBounds());
          for (var $l1 = 1, $end1 = this.ibulletCount; $l1 <= $end1; $l1++) {
            l = $l1;
            if (this.arraliensalive[i - 1][k - 1] === true) {
              recCurrentBullet.$assign(this.arrplayerbullets[l - 1].GetBounds());
              if (recCurrentBullet.IntersectsWith(recCurrentAlien)) {
                this.decreaseAlienHealth(i,k);
                this.arrplayerbullets[l - 1].SetTop(-50);
              };
            };
          };
        };
      };
    };
    this.tmrExplosionTimer = function (Sender) {
      if (this.iexplosion === 16) {
        if ((this.ibossLefthealth !== 0) && (this.ibossRightHealth === 0)) {
          this.imgboss.FPicture.LoadFromFile("Bossrightbroken.png");
        };
        if ((this.ibossLefthealth === 0) && (this.ibossRightHealth !== 0)) {
          this.imgboss.FPicture.LoadFromFile("Bossleftbroken.png");
        };
        if ((this.ibossLefthealth === 0) && (this.ibossRightHealth === 0)) {
          this.imgboss.FPicture.LoadFromFile("Bossbothbroken.png");
        };
        this.iexplosion = 0;
        this.tmrExplosion.SetEnabled(false);
        this.tmrExplosion.SetInterval(20);
        this.sExplosion = "";
      } else {
        this.iexplosion += 1;
        if (this.sExplosion === "Left") {
          this.imgbullet.SetLeft(this.imgbossMain2.GetLeft() - 106);
          this.imgbullet.SetTop(this.imgbossMain2.GetTop() - 10);
        };
        if (this.sExplosion === "Right") {
          this.imgbullet.SetLeft(this.imgbossMain2.GetLeft() + 98);
          this.imgbullet.SetTop(this.imgbossMain2.GetTop() - 10);
        };
        this.imgbullet.FPicture.LoadFromFile("Explosion\\" + pas["System.SysUtils"].IntToStr(this.iexplosion) + ".png");
      };
    };
    this.tmrAlienShootTimer = function (Sender) {
      var iRand = 0;
      var iPercentage = 0;
      iPercentage = pas.System.Random(100) + 1;
      iRand = pas.System.Random(8) + 1;
      if (this.arraliensalive[this.arraliensBottom[iRand - 1] - 1][iRand - 1] === true) {
        this.ialienbulletcount += 1;
        this.arraliensbullets[this.ialienbulletcount - 1] = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[$mod.Form1]);
        var $with = this.arraliensbullets[this.ialienbulletcount - 1];
        $with.SetParent(this.pnlgame);
        $with.SetLeft(this.arrAliens[this.arraliensBottom[iRand - 1] - 1][iRand - 1].GetLeft() + 13);
        $with.SetTop(this.arrAliens[this.arraliensBottom[iRand - 1] - 1][iRand - 1].GetTop() + 17);
        $with.SetStretch(true);
        $with.FPicture.LoadFromFile("Alienlazer.png");
        $with.SetHeight(30);
        $with.SetWidth(20);
      };
    };
    this.tmrmovealienbulletsTimer = function (Sender) {
      var i = 0;
      var imgbullet = null;
      if (this.ialienbulletcount !== 0) {
        for (var $l = 1, $end = this.ialienbulletcount; $l <= $end; $l++) {
          i = $l;
          imgbullet = this.arraliensbullets[i - 1];
          imgbullet.SetTop(imgbullet.GetTop() + 2);
          imgbullet.Repaint();
        };
      };
    };
    this.tmrPowerupsTimer = function (Sender) {
      this.imgpowerup = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[$mod.Form1]);
      var $with = this.imgpowerup;
      $with.SetParent(this.pnlgame);
      $with.SetStretch(true);
      $with.SetWidth(30);
      $with.SetHeight(30);
      $with.SetLeft(pas.System.Random(350) + 50);
      $with.SetTop(pas.System.Random(100) + 300);
      if (this.bboss === false) {
        $with.SetTag(1);
        $with.FPicture.LoadFromFile("Heart.png");
      };
      if (this.bboss === true) {
        $with.SetTag(2);
      };
      $with.OnMouseDown = rtl.createCallback(this,"usepowerup");
      this.imgpowerup.BringToFront();
      this.tmrdespawnPowerup.SetEnabled(true);
    };
    this.tmrdespawnPowerupTimer = function (Sender) {
      this.imgpowerup.Free$1();
      this.tmrdespawnPowerup.SetEnabled(false);
    };
    this.tmrHitsTimer = function (Sender) {
      var i = 0;
      var k = 0;
      var imgbullet = null;
      var rectalien = pas["Winapi.Windows"].TRect.$new();
      var rectplayer1 = pas["Winapi.Windows"].TRect.$new();
      var rectplayer2 = pas["Winapi.Windows"].TRect.$new();
      var rectplayerbullet = pas["Winapi.Windows"].TRect.$new();
      if (this.ialienbulletcount !== 0) {
        for (var $l = 1, $end = this.ialienbulletcount; $l <= $end; $l++) {
          i = $l;
          imgbullet = this.arraliensbullets[i - 1];
          rectalien.$assign(imgbullet.GetBounds());
          rectplayer1.$assign(this.imgplayerhb1.GetBounds());
          rectplayer2.$assign(this.imgplayerhb2.GetBounds());
          for (var $l1 = 1, $end1 = this.ibulletCount; $l1 <= $end1; $l1++) {
            k = $l1;
            rectplayerbullet.$assign(this.arrplayerbullets[k - 1].GetBounds());
            if (rectalien.IntersectsWith(rectplayerbullet)) {
              this.ikillalienbullet = i;
              this.ikillbullet = k;
              return;
            };
          };
          if (rectalien.IntersectsWith(rectplayer2) || rectalien.IntersectsWith(rectplayer1)) {
            this.damageplayer();
            imgbullet.SetTop(531);
          };
          if (imgbullet.GetTop() > 530) {
            this.ikillalienbullet = i;
          };
        };
      };
    };
    this.tmrBossMoveTimer = function (Sender) {
      var irand = 0;
      if (this.imgboss.GetLeft() < 20) this.shbossdirection = "R";
      if (this.imgboss.GetLeft() > 155) this.shbossdirection = "L";
      if (this.imgboss.GetTop() < 130) this.svbossdirection = "D";
      if (this.imgboss.GetTop() > 200) this.svbossdirection = "U";
      irand = pas.System.Random(2);
      if (this.shbossdirection === "L") {
        this.imgboss.SetLeft(this.imgboss.GetLeft() - 2);
        this.imgbossLefthb1.SetLeft(this.imgbossLefthb1.GetLeft() - 2);
        this.imgBossLefthb2.SetLeft(this.imgBossLefthb2.GetLeft() - 2);
        this.pblefthealth.SetLeft(this.pblefthealth.GetLeft() - 2);
        this.pbrighthealth.SetLeft(this.pbrighthealth.GetLeft() - 2);
        this.imgbossRighthb1.SetLeft(this.imgbossRighthb1.GetLeft() - 2);
        this.imgBossRighthb2.SetLeft(this.imgBossRighthb2.GetLeft() - 2);
        this.imgbossMain1.SetLeft(this.imgbossMain1.GetLeft() - 2);
        this.imgbossMain2.SetLeft(this.imgbossMain2.GetLeft() - 2);
        this.imgbossMain3.SetLeft(this.imgbossMain3.GetLeft() - 2);
        this.imgbossMain4.SetLeft(this.imgbossMain4.GetLeft() - 2);
        this.imgbossMain5.SetLeft(this.imgbossMain5.GetLeft() - 2);
      };
      if (this.shbossdirection === "R") {
        this.imgboss.SetLeft(this.imgboss.GetLeft() + 2);
        this.imgbossLefthb1.SetLeft(this.imgbossLefthb1.GetLeft() + 2);
        this.imgBossLefthb2.SetLeft(this.imgBossLefthb2.GetLeft() + 2);
        this.pblefthealth.SetLeft(this.pblefthealth.GetLeft() + 2);
        this.pbrighthealth.SetLeft(this.pbrighthealth.GetLeft() + 2);
        this.imgbossRighthb1.SetLeft(this.imgbossRighthb1.GetLeft() + 2);
        this.imgBossRighthb2.SetLeft(this.imgBossRighthb2.GetLeft() + 2);
        this.imgbossMain1.SetLeft(this.imgbossMain1.GetLeft() + 2);
        this.imgbossMain2.SetLeft(this.imgbossMain2.GetLeft() + 2);
        this.imgbossMain3.SetLeft(this.imgbossMain3.GetLeft() + 2);
        this.imgbossMain4.SetLeft(this.imgbossMain4.GetLeft() + 2);
        this.imgbossMain5.SetLeft(this.imgbossMain5.GetLeft() + 2);
      };
      if (this.svbossdirection === "U") {
        this.imgboss.SetTop(this.imgboss.GetTop() - irand);
        this.imgbossLefthb1.SetTop(this.imgbossLefthb1.GetTop() - irand);
        this.imgBossLefthb2.SetTop(this.imgBossLefthb2.GetTop() - irand);
        this.pblefthealth.SetTop(this.pblefthealth.GetTop() - irand);
        this.pbrighthealth.SetTop(this.pbrighthealth.GetTop() - irand);
        this.imgbossRighthb1.SetTop(this.imgbossRighthb1.GetTop() - irand);
        this.imgBossRighthb2.SetTop(this.imgBossRighthb2.GetTop() - irand);
        this.imgbossMain1.SetTop(this.imgbossMain1.GetTop() - irand);
        this.imgbossMain2.SetTop(this.imgbossMain2.GetTop() - irand);
        this.imgbossMain3.SetTop(this.imgbossMain3.GetTop() - irand);
        this.imgbossMain4.SetTop(this.imgbossMain4.GetTop() - irand);
        this.imgbossMain5.SetTop(this.imgbossMain5.GetTop() - irand);
      };
      if (this.svbossdirection === "D") {
        this.imgboss.SetTop(this.imgboss.GetTop() + irand);
        this.imgbossLefthb1.SetTop(this.imgbossLefthb1.GetTop() + irand);
        this.imgBossLefthb2.SetTop(this.imgBossLefthb2.GetTop() + irand);
        this.pblefthealth.SetTop(this.pblefthealth.GetTop() + irand);
        this.pbrighthealth.SetTop(this.pbrighthealth.GetTop() + irand);
        this.imgbossRighthb1.SetTop(this.imgbossRighthb1.GetTop() + irand);
        this.imgBossRighthb2.SetTop(this.imgBossRighthb2.GetTop() + irand);
        this.imgbossMain1.SetTop(this.imgbossMain1.GetTop() + irand);
        this.imgbossMain2.SetTop(this.imgbossMain2.GetTop() + irand);
        this.imgbossMain3.SetTop(this.imgbossMain3.GetTop() + irand);
        this.imgbossMain4.SetTop(this.imgbossMain4.GetTop() + irand);
        this.imgbossMain5.SetTop(this.imgbossMain5.GetTop() + irand);
      };
      this.imgboss.Repaint();
    };
    this.tmrBossHitTimer = function (Sender) {
      var i = 0;
      var rectBullet = pas["Winapi.Windows"].TRect.$new();
      if (this.ibulletCount !== 0) {
        for (var $l = 1, $end = this.ibulletCount; $l <= $end; $l++) {
          i = $l;
          rectBullet.$assign(this.arrplayerbullets[i - 1].GetBounds());
          if (rectBullet.IntersectsWith(this.imgbossLefthb1.GetBounds()) || rectBullet.IntersectsWith(this.imgBossLefthb2.GetBounds())) {
            this.ikillbullet = i;
            this.arrplayerbullets[i - 1].SetTop(0);
            this.ibossLefthealth -= 3;
            if ((this.ibossLefthealth === 0) && (this.ibossRightHealth === 0)) {
              this.pblefthealth.Hide();
              this.imgbullet.SetHeight(70);
              this.imgbullet.SetWidth(70);
              this.imgbossLefthb1.SetLeft(-450);
              this.imgBossLefthb2.SetLeft(-450);
              this.sExplosion = "Left";
              this.tmrExplosion.SetInterval(100);
              this.tmrExplosion.SetEnabled(true);
              return;
            };
            if ((this.ibossLefthealth === 0) && (this.ibossRightHealth !== 0)) {
              this.pblefthealth.Hide();
              this.imgbullet.SetHeight(70);
              this.imgbullet.SetWidth(70);
              this.imgbossLefthb1.SetLeft(-450);
              this.imgBossLefthb2.SetLeft(-450);
              this.sExplosion = "Left";
              this.tmrExplosion.SetInterval(100);
              this.tmrExplosion.SetEnabled(true);
              return;
            };
            if (this.ibossLefthealth === 20) this.pblefthealth.SetState(pas["Vcl.ComCtrls"].TProgressBarState.pbsPaused);
            if (this.ibossLefthealth === 8) this.pblefthealth.SetState(pas["Vcl.ComCtrls"].TProgressBarState.pbsError);
            this.pblefthealth.SetPosition(3 * this.ibossLefthealth);
            this.pblefthealth.Show();
            this.tmrprogresshideLeft.SetEnabled(false);
            this.tmrprogresshideLeft.SetEnabled(true);
          };
          if (rectBullet.IntersectsWith(this.imgbossRighthb1.GetBounds()) || rectBullet.IntersectsWith(this.imgBossRighthb2.GetBounds())) {
            this.ikillbullet = i;
            this.arrplayerbullets[i - 1].SetTop(0);
            this.ibossRightHealth -= 3;
            if ((this.ibossLefthealth === 0) && (this.ibossRightHealth === 0)) {
              this.pbrighthealth.Hide();
              this.imgbullet.SetHeight(70);
              this.imgbullet.SetWidth(70);
              this.imgbossRighthb1.SetLeft(-450);
              this.imgBossRighthb2.SetLeft(-450);
              this.sExplosion = "Right";
              this.tmrExplosion.SetInterval(100);
              this.tmrExplosion.SetEnabled(true);
              return;
            };
            if ((this.ibossLefthealth !== 0) && (this.ibossRightHealth === 0)) {
              this.pbrighthealth.Hide();
              this.imgbullet.SetHeight(70);
              this.imgbullet.SetWidth(70);
              this.imgbossRighthb1.SetLeft(-450);
              this.imgBossRighthb2.SetLeft(-450);
              this.sExplosion = "Right";
              this.tmrExplosion.SetInterval(100);
              this.tmrExplosion.SetEnabled(true);
              return;
            };
            if (this.ibossRightHealth === 20) this.pbrighthealth.SetState(pas["Vcl.ComCtrls"].TProgressBarState.pbsPaused);
            if (this.ibossRightHealth === 8) this.pbrighthealth.SetState(pas["Vcl.ComCtrls"].TProgressBarState.pbsError);
            this.pbrighthealth.SetPosition(3 * this.ibossRightHealth);
            this.pbrighthealth.Show();
            this.tmrprogresshideright.SetEnabled(false);
            this.tmrprogresshideright.SetEnabled(true);
          };
          if (rectBullet.IntersectsWith(this.imgbossMain1.GetBounds()) || rectBullet.IntersectsWith(this.imgbossMain2.GetBounds()) || rectBullet.IntersectsWith(this.imgbossMain3.GetBounds()) || rectBullet.IntersectsWith(this.imgbossMain4.GetBounds()) || rectBullet.IntersectsWith(this.imgbossMain5.GetBounds())) {
            this.ikillbullet = i;
            this.arrplayerbullets[i - 1].SetTop(0);
            this.ibossMainHealth -= 1;
            if (this.ibossMainHealth === 60) this.pbmainhealth.SetState(pas["Vcl.ComCtrls"].TProgressBarState.pbsPaused);
            if (this.ibossMainHealth === 20) this.pbmainhealth.SetState(pas["Vcl.ComCtrls"].TProgressBarState.pbsError);
            this.pbmainhealth.SetPosition(this.ibossMainHealth);
          };
        };
      };
    };
    this.tmrprogresshideLeftTimer = function (Sender) {
      this.pblefthealth.SetVisible(false);
      this.tmrprogresshideLeft.SetEnabled(false);
    };
    this.tmrprogresshiderightTimer = function (Sender) {
      this.pbrighthealth.SetVisible(false);
      this.tmrprogresshideright.SetEnabled(false);
    };
    this.tmrBossSpecialattackTimer = function (Sender) {
      var iAttack = 0;
      iAttack = 1;
      if (iAttack === 1) {
        this.SpawnGoon();
      };
    };
    this.tmrMoveBossGoonsTimer = function (Sender) {
      var i = 0;
      var iCurrentGoon = null;
      if (this.iGoonAmount !== 0) {
        for (var $l = 1, $end = this.iGoonAmount; $l <= $end; $l++) {
          i = $l;
          iCurrentGoon = this.arrbossgoons[i - 1];
          if (iCurrentGoon.GetLeft() < 10) this.arrGoonxdirections[i - 1] = "R";
          if (iCurrentGoon.GetLeft() > 400) this.arrGoonxdirections[i - 1] = "L";
          if (iCurrentGoon.GetTop() < 120) this.arrgoonydirections[i - 1] = "D";
          if (iCurrentGoon.GetTop() > 330) this.arrgoonydirections[i - 1] = "U";
          if (this.arrGoonxdirections[i - 1] === "R") this.arrbossgoons[i - 1].SetLeft(this.arrbossgoons[i - 1].GetLeft() + this.arrbossGoonsSpeed[i - 1]);
          if (this.arrGoonxdirections[i - 1] === "L") this.arrbossgoons[i - 1].SetLeft(this.arrbossgoons[i - 1].GetLeft() - this.arrbossGoonsSpeed[i - 1]);
          if (this.arrgoonydirections[i - 1] === "U") this.arrbossgoons[i - 1].SetTop(this.arrbossgoons[i - 1].GetTop() - this.arrbossGoonsSpeed[i - 1]);
          if (this.arrgoonydirections[i - 1] === "D") this.arrbossgoons[i - 1].SetTop(this.arrbossgoons[i - 1].GetTop() + this.arrbossGoonsSpeed[i - 1]);
        };
      };
    };
    this.tmrGoonsHItTimer = function (Sender) {
      var i = 0;
      var k = 0;
      var rectplayerbullet = pas["Winapi.Windows"].TRect.$new();
      var rectgoon = pas["Winapi.Windows"].TRect.$new();
      for (var $l = 1, $end = this.ibulletCount; $l <= $end; $l++) {
        i = $l;
        rectplayerbullet.$assign(this.arrplayerbullets[i - 1].GetBounds());
        for (var $l1 = 1, $end1 = this.iGoonAmount; $l1 <= $end1; $l1++) {
          k = $l1;
          rectgoon.$assign(this.arrbossgoons[k - 1].GetBounds());
          if (rectplayerbullet.IntersectsWith(rectgoon)) {
            this.arrplayerbullets[i - 1].SetTop(-50);
            this.ikillbullet = i;
            if (this.arrbossGoonsHealth[k - 1] !== 0) this.arrbossGoonsHealth[k - 1] -= 1;
            if (this.arrbossGoonsHealth[k - 1] === 0) {
              this.ikillgoon = k;
            };
          };
        };
      };
    };
    this.tmrGoonsKillTimer = function (Sender) {
      var i = 0;
      if (this.ikillgoon !== 0) {
        this.arrbossgoons[this.ikillgoon - 1].Free$1();
        this.arrbossGoonsTimers[this.ikillgoon - 1].Free$1();
        for (var $l = this.ikillgoon, $end = this.iGoonAmount - 1; $l <= $end; $l++) {
          i = $l;
          this.arrbossgoons[i - 1] = this.arrbossgoons[(i + 1) - 1];
          this.arrbossGoonsSpeed[i - 1] = this.arrbossGoonsSpeed[(i + 1) - 1];
          this.arrbossGoonsHealth[i - 1] = this.arrbossGoonsHealth[(i + 1) - 1];
          this.arrbossGoonsType[i - 1] = this.arrbossGoonsType[(i + 1) - 1];
          this.arrbossGoonsTimers[i - 1] = this.arrbossGoonsTimers[(i + 1) - 1];
          this.arrbossGoonsTimers[i - 1].SetTag(this.arrbossGoonsTimers[(i + 1) - 1].FTag - 1);
        };
        this.iGoonAmount -= 1;
        this.ikillgoon = 0;
      };
    };
    this.tmrMoveGoonBulletsTimer = function (Sender) {
      var i = 0;
      if (this.iGoonBullets !== 0) {
        for (var $l = 1, $end = this.iGoonBullets; $l <= $end; $l++) {
          i = $l;
          this.arrGoonbullets[i - 1].SetTop(this.arrGoonbullets[i - 1].GetTop() + 2);
          this.arrGoonbullets[i - 1].Repaint();
        };
      };
    };
    this.tmrkillgoonbulletsTimer = function (Sender) {
      var k = 0;
      var i = 0;
      for (var $l = 1, $end = this.iGoonBullets; $l <= $end; $l++) {
        i = $l;
        if (this.arrGoonbullets[i - 1].GetTop() > 530) {
          this.ikillgoonbullet = i;
          this.arrGoonbullets[i - 1].SetTop(700);
          return;
        };
        if (this.arrGoonbullets[i - 1].GetBounds().IntersectsWith(this.imgplayerhb2.GetBounds()) || this.arrGoonbullets[i - 1].GetBounds().IntersectsWith(this.imgplayerhb1.GetBounds())) {
          this.damageplayer();
          this.arrGoonbullets[i - 1].SetTop(700);
          this.ikillgoonbullet = i;
          return;
        };
        for (var $l1 = 1, $end1 = this.ibulletCount; $l1 <= $end1; $l1++) {
          k = $l1;
          if (this.arrGoonbullets[i - 1].GetBounds().IntersectsWith(this.arrplayerbullets[k - 1].GetBounds())) {
            this.arrGoonbullets[i - 1].SetTop(700);
            this.arrplayerbullets[k - 1].SetTop(-50);
            this.ikillgoonbullet = i;
            this.ikillbullet = k;
            return;
          };
        };
      };
    };
    this.Loadinvaders = function (iDifficulty) {
      var i = 0;
      var k = 0;
      var istartleft = 0;
      var istarttop = 0;
      var ihealth = 0;
      this.igamedifficulty = 3;
      if (iDifficulty === 1) {
        this.tmrAlienShoot.SetInterval(1300);
        this.tmrmoveAliens.SetInterval(25);
        this.tmrmovealienbullets.SetInterval(30);
        this.tmrPowerups.SetInterval(15000);
        this.tmrPowerups.SetEnabled(true);
      };
      if (iDifficulty === 2) {
        this.tmrAlienShoot.SetInterval(1200);
        this.tmrmoveAliens.SetInterval(25);
        this.tmrmovealienbullets.SetInterval(25);
        this.tmrPowerups.SetInterval(20000);
        this.tmrPowerups.SetEnabled(true);
      };
      if (iDifficulty === 3) {
        this.tmrAlienShoot.SetInterval(1100);
        this.tmrmoveAliens.SetInterval(20);
        this.tmrmovealienbullets.SetInterval(20);
        this.tmrPowerups.SetInterval(20000);
        this.tmrPowerups.SetEnabled(true);
      };
      this.iBottomRow = this.igamedifficulty * 2;
      istarttop = 80;
      istartleft = 45;
      for (var $l = 1, $end = 2 * this.igamedifficulty; $l <= $end; $l++) {
        i = $l;
        istartleft = 45;
        for (k = 1; k <= 8; k++) {
          this.arraliensBottom[k - 1] = this.igamedifficulty * 2;
          ihealth = this.RandomizeAlien(iDifficulty);
          this.arraliensHealth[i - 1][k - 1] = ihealth;
          this.arraliensalive[i - 1][k - 1] = true;
          this.arrAliens[i - 1][k - 1] = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[$mod.Form1]);
          var $with = this.arrAliens[i - 1][k - 1];
          $with.SetParent(this.pnlgame);
          $with.Name = "alienR" + pas["System.SysUtils"].IntToStr(i) + "F" + pas["System.SysUtils"].IntToStr(k);
          $with.SetTag(pas["System.SysUtils"].StrToInt(pas["System.SysUtils"].IntToStr(i) + pas["System.SysUtils"].IntToStr(k)));
          $with.SetLeft(istartleft);
          $with.SetTop(istarttop);
          $with.FPicture.LoadFromFile("Invader" + pas["System.SysUtils"].IntToStr(ihealth) + ".png");
          $with.SetStretch(true);
          $with.SetProportional(true);
          $with.SetWidth(40);
          $with.SetHeight(30);
          $with.OnMouseDown = this.pnlgame.OnMouseDown;
          $with.OnMouseUp = this.pnlgame.OnMouseUp;
          istartleft += 43;
        };
        istarttop += 35;
      };
      this.tmrAlienShoot.SetEnabled(true);
    };
    this.RandomizeAlien = function (iDifficulty) {
      var Result = 0;
      var iRand = 0;
      var ihealth = 0;
      iRand = pas.System.Random(100) + 1;
      var $tmp = iDifficulty;
      if ($tmp === 1) {
        if (iRand in rtl.createSet(null,1,50)) ihealth = 1;
        if (iRand in rtl.createSet(null,51,85)) ihealth = 2;
        if (iRand in rtl.createSet(null,86,100)) ihealth = 3;
      } else if ($tmp === 2) {
        if (iRand in rtl.createSet(null,1,35)) ihealth = 1;
        if (iRand in rtl.createSet(null,36,75)) ihealth = 2;
        if (iRand in rtl.createSet(null,76,100)) ihealth = 3;
      } else if ($tmp === 3) {
        if (iRand in rtl.createSet(null,1,10)) ihealth = 1;
        if (iRand in rtl.createSet(null,11,45)) ihealth = 2;
        if (iRand in rtl.createSet(null,46,100)) ihealth = 3;
      };
      Result = ihealth;
      return Result;
    };
    this.killalien = function (alien) {
      var irow = 0;
      var ifile = 0;
      var i = 0;
      var k = 0;
      var blastrow = false;
      this.ialiensalive -= 1;
      irow = pas["System.SysUtils"].StrToInt(pas["System.SysUtils"].IntToStr(alien.FTag).charAt(0));
      ifile = pas["System.SysUtils"].StrToInt(pas["System.SysUtils"].IntToStr(alien.FTag).charAt(1));
      this.arraliensalive[irow - 1][ifile - 1] = false;
      blastrow = false;
      i = 0;
      if (this.arraliensLEFT[irow - 1] === ifile) {
        for (var $l = 8; $l >= 1; $l--) {
          i = $l;
          if (this.arraliensalive[irow - 1][i - 1] === true) this.arraliensLEFT[irow - 1] = i;
        };
      };
      if (this.arraliensRIGHT[irow - 1] === ifile) {
        for (i = 1; i <= 8; i++) if (this.arraliensalive[irow - 1][i - 1] === true) this.arraliensRIGHT[irow - 1] = i;
      };
      i = this.igamedifficulty;
      if (irow === this.arraliensBottom[ifile - 1]) {
        if (this.arraliensBottom[ifile - 1] === irow) {
          for (var $l1 = this.igamedifficulty * 2; $l1 >= 1; $l1--) {
            k = $l1;
            if (this.arraliensalive[k - 1][ifile - 1] === true) {
              this.arraliensBottom[ifile - 1] = k;
              break;
            };
          };
        };
      };
      this.arrAliens[irow - 1][ifile - 1].FPicture.LoadFromFile("1.png");
      this.imgbullet.SetLeft(this.arrAliens[irow - 1][ifile - 1].GetLeft());
      this.imgbullet.SetTop(this.arrAliens[irow - 1][ifile - 1].GetTop() - 4);
      this.tmrExplosion.SetEnabled(true);
      this.arrAliens[irow - 1][ifile - 1].SetPicture(null);
      this.arrAliens[irow - 1][ifile - 1].Free$1();
      for (var $l2 = this.igamedifficulty * 2; $l2 >= 1; $l2--) {
        i = $l2;
        for (k = 1; k <= 8; k++) {
          if (blastrow === false) {
            if (this.arraliensalive[i - 1][k - 1] === true) {
              this.iBottomRow = i;
              blastrow = true;
            };
          };
        };
      };
      var $tmp = this.ialiensalive;
      if ($tmp === 40) {
        this.tmrmoveAliens.SetInterval(this.tmrmoveAliens.FInterval + 5)}
       else if ($tmp === 30) {
        this.tmrmoveAliens.SetInterval(this.tmrmoveAliens.FInterval + 5)}
       else if ($tmp === 20) {
        this.tmrmoveAliens.SetInterval(this.tmrmoveAliens.FInterval + 5)}
       else if ($tmp === 10) this.tmrmoveAliens.SetInterval(this.tmrmoveAliens.FInterval + 5);
      this.lbl1.SetCaption(pas["System.SysUtils"].IntToStr(this.ialiensalive));
      if (this.ialiensalive === 0) {
        this.StartBossFight();
      };
    };
    this.decreaseAlienHealth = function (irow, ifile) {
      if (this.arraliensHealth[irow - 1][ifile - 1] === 1) {
        this.arraliensHealth[irow - 1][ifile - 1] -= 1;
        this.killalien(this.arrAliens[irow - 1][ifile - 1]);
        this.iscore += 100;
        this.lblscore.SetCaption(pas["System.SysUtils"].IntToStr(this.iscore));
      } else {
        this.iscore += 50;
        this.lblscore.SetCaption(pas["System.SysUtils"].IntToStr(this.iscore));
        this.arraliensHealth[irow - 1][ifile - 1] -= 1;
        this.arrAliens[irow - 1][ifile - 1].FPicture.LoadFromFile("Invader" + pas["System.SysUtils"].IntToStr(this.arraliensHealth[irow - 1][ifile - 1]) + ".png");
      };
    };
    this.damageplayer = function () {
      if (this.iplayerHealth !== 1) {
        rtl.as(this.FindComponent("Imgheart" + pas["System.SysUtils"].IntToStr(this.iplayerHealth)),pas["Vcl.ExtCtrls"].TImage).SetPicture(null);
        this.iplayerHealth -= 1;
      } else {
        this.tmrExplosion.SetEnabled(false);
        this.tmrAlienShoot.SetEnabled(false);
        this.tmrmoveAliens.SetEnabled(false);
        this.tmrshoot.SetEnabled(false);
        this.tmrAlienHit.SetEnabled(false);
        this.tmrplayerbulletmovement.SetEnabled(false);
        this.tmrmovealienbullets.SetEnabled(false);
        this.tmrBulletkills.SetEnabled(false);
        this.tmrAlienShoot.SetEnabled(false);
        this.ibulletCount = 0;
        this.ialienbulletcount = 0;
        this.pnlendgame = pas["Vcl.ExtCtrls"].TPanel.$create("Create$1",[$mod.Form1]);
        var $with = this.pnlendgame;
        $with.SetParent(this.pnlgame);
        $with.SetParentBackground(false);
        $with.SetLeft(105);
        $with.SetTop(144);
        $with.SetWidth(297);
        $with.SetHeight(225);
        $with.SetColor(255);
        this.lblendgame2 = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[$mod.Form1]);
        var $with1 = this.lblendgame2;
        $with1.SetParent(this.pnlendgame);
        $with1.SetLeft(0);
        $with1.SetTop(56);
        $with1.SetWidth(297);
        $with1.SetHeight(110);
        $with1.SetAutoSize(false);
        $with1.SetAlignment(pas["Vcl.Controls"].TAlignment.taCenter);
        $with1.SetLayout(pas["Vcl.Controls"].TTextLayout.tlCenter);
        $with1.Font.SetSize(20);
        $with1.Font.SetColor(65280);
        $with1.Font.SetStyle(rtl.createSet(pas["Vcl.Graphics"].TFontStyle.fsBold));
        $with1.SetCaption("Score :" + pas["System.SysUtils"].IntToStr(this.iscore));
        this.lblendgame1 = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[$mod.Form1]);
        var $with2 = this.lblendgame1;
        $with2.SetParent(this.pnlendgame);
        $with2.SetLeft(0);
        $with2.SetTop(0);
        $with2.SetWidth(297);
        $with2.SetHeight(110);
        $with2.SetAutoSize(false);
        $with2.SetAlignment(pas["Vcl.Controls"].TAlignment.taCenter);
        $with2.SetLayout(pas["Vcl.Controls"].TTextLayout.tlCenter);
        $with2.Font.SetSize(24);
        $with2.Font.SetColor(16777215);
        $with2.Font.SetStyle(rtl.createSet(pas["Vcl.Graphics"].TFontStyle.fsBold));
        $with2.SetCaption("You Lost!");
        this.btnendgame = pas["Vcl.StdCtrls"].TButton.$create("Create$1",[$mod.Form1]);
        var $with3 = this.btnendgame;
        $with3.SetParent(this.pnlendgame);
        $with3.SetLeft(67);
        $with3.SetTop(148);
        $with3.SetWidth(160);
        $with3.SetHeight(60);
        $with3.Font.SetSize(14);
        $with3.Font.SetStyle(rtl.createSet(pas["Vcl.Graphics"].TFontStyle.fsBold));
        $with3.SetCaption("Play Again");
        this.imgheart1.SetPicture(null);
      };
    };
    this.StartBossFight = function () {
      this.imgboss.Show();
      this.pbmainhealth.Show();
      this.pblefthealth.Show();
      this.pbrighthealth.Show();
      this.tmrmoveAliens.SetEnabled(false);
      this.tmrAlienShoot.SetEnabled(false);
      this.tmrAlienHit.SetEnabled(false);
      this.tmrHits.SetEnabled(false);
      this.tmrprogresshideLeft.SetEnabled(true);
      this.tmrkillgoonbullets.SetEnabled(true);
      this.tmrprogresshideright.SetEnabled(true);
      this.tmrBossMove.SetEnabled(true);
      this.tmrMoveGoonBullets.SetEnabled(true);
      this.tmrBossHit.SetEnabled(true);
      this.tmrBossSpecialattack.SetEnabled(true);
      this.tmrMoveBossGoons.SetEnabled(true);
      this.tmrGoonsHIt.SetEnabled(true);
      this.bboss = true;
      this.tmrPowerups.SetEnabled(true);
    };
    this.usepowerup = function (Sender, Button, Shift, X, Y) {
      var $tmp = rtl.as(Sender,pas["Vcl.ExtCtrls"].TImage).FTag;
      if ($tmp === 1) {
        this.imgpowerup.Free$1();
        this.tmrdespawnPowerup.SetEnabled(false);
        if (this.iplayerHealth !== 3) {
          this.iplayerHealth += 1;
          rtl.as(this.FindComponent("imgheart" + pas["System.SysUtils"].IntToStr(this.iplayerHealth)),pas["Vcl.ExtCtrls"].TImage).FPicture.LoadFromFile("Heart.png");
        } else {
          this.iscore += 100;
          this.lblscore.SetCaption(pas["System.SysUtils"].IntToStr(this.iscore));
        };
      };
    };
    this.SpawnGoon = function () {
      var iGoonType = 0;
      var igoondirection = 0;
      var sgoontype = "";
      var sgoonystartdirection = "";
      var sgoonxstartdirection = "";
      if (this.iGoonAmount < 5) {
        pas["System.SysUtils"].Randomize();
        igoondirection = pas.System.Random(2) + 1;
        if (igoondirection === 1) sgoonxstartdirection = "L";
        if (igoondirection === 2) sgoonxstartdirection = "R";
        igoondirection = pas.System.Random(2) + 1;
        if (igoondirection === 1) sgoonystartdirection = "U";
        if (igoondirection === 2) sgoonystartdirection = "D";
        iGoonType = pas.System.Random(3) + 1;
        if (iGoonType === 1) sgoontype = "Normal";
        if (iGoonType === 2) sgoontype = "Tank";
        if (iGoonType === 3) sgoontype = "Quick";
        this.iGoonAmount += 1;
        this.arrbossgoons[this.iGoonAmount - 1] = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[$mod.Form1]);
        var $with = this.arrbossgoons[this.iGoonAmount - 1];
        $with.SetParent(this.pnlgame);
        if (sgoontype === "Normal") {
          $with.SetHeight(30);
          $with.SetWidth(40);
          this.arrbossGoonsHealth[this.iGoonAmount - 1] = 3;
          this.arrbossGoonsSpeed[this.iGoonAmount - 1] = 3;
          this.arrbossGoonsTimers[this.iGoonAmount - 1] = pas["Vcl.ExtCtrls"].TTimer.$create("Create$1",[$mod.Form1]);
          this.arrbossGoonsTimers[this.iGoonAmount - 1].SetInterval(4500);
          this.arrbossGoonsTimers[this.iGoonAmount - 1].SetEnabled(true);
          this.arrbossGoonsTimers[this.iGoonAmount - 1].SetTag(this.iGoonAmount);
          this.arrbossGoonsTimers[this.iGoonAmount - 1].OnTimer = rtl.createCallback(this,"GoonShoot");
        };
        if (sgoontype === "Tank") {
          $with.SetHeight(20);
          $with.SetWidth(50);
          this.arrbossGoonsHealth[this.iGoonAmount - 1] = 5;
          this.arrbossGoonsSpeed[this.iGoonAmount - 1] = 2;
          this.arrbossGoonsTimers[this.iGoonAmount - 1] = pas["Vcl.ExtCtrls"].TTimer.$create("Create$1",[$mod.Form1]);
          this.arrbossGoonsTimers[this.iGoonAmount - 1].SetInterval(6000);
          this.arrbossGoonsTimers[this.iGoonAmount - 1].SetEnabled(true);
          this.arrbossGoonsTimers[this.iGoonAmount - 1].SetTag(this.iGoonAmount);
          this.arrbossGoonsTimers[this.iGoonAmount - 1].OnTimer = rtl.createCallback(this,"GoonShoot");
        };
        if (sgoontype === "Quick") {
          $with.SetHeight(35);
          $with.SetWidth(35);
          this.arrbossGoonsHealth[this.iGoonAmount - 1] = 2;
          this.arrbossGoonsSpeed[this.iGoonAmount - 1] = 4;
          this.arrbossGoonsTimers[this.iGoonAmount - 1] = pas["Vcl.ExtCtrls"].TTimer.$create("Create$1",[$mod.Form1]);
          this.arrbossGoonsTimers[this.iGoonAmount - 1].SetInterval(3000);
          this.arrbossGoonsTimers[this.iGoonAmount - 1].SetEnabled(true);
          this.arrbossGoonsTimers[this.iGoonAmount - 1].SetTag(this.iGoonAmount);
          this.arrbossGoonsTimers[this.iGoonAmount - 1].OnTimer = rtl.createCallback(this,"GoonShoot");
        };
        $with.SetStretch(true);
        this.arrbossGoonsType[this.iGoonAmount - 1] = sgoontype;
        this.arrGoonxdirections[this.iGoonAmount - 1] = sgoonxstartdirection;
        this.arrgoonydirections[this.iGoonAmount - 1] = sgoonystartdirection;
        $with.FPicture.LoadFromFile(sgoontype + ".png");
        $with.SetLeft(this.imgbossMain5.GetLeft() + 30);
        $with.SetTop(this.imgbossMain5.GetTop() + 5);
      };
    };
    this.GoonShoot = function (sender) {
      this.iGoonBullets += 1;
      this.arrGoonbullets[this.iGoonBullets - 1] = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[$mod.Form1]);
      var $with = this.arrGoonbullets[this.iGoonBullets - 1];
      $with.SetParent(this.pnlgame);
      $with.SetHeight(30);
      $with.SetWidth(20);
      $with.FPicture.LoadFromFile("alienlazer.png");
      $with.SetStretch(true);
      $with.SetLeft(this.arrbossgoons[rtl.as(sender,pas["Vcl.ExtCtrls"].TTimer).FTag - 1].GetLeft());
      $with.SetTop(this.arrbossgoons[rtl.as(sender,pas["Vcl.ExtCtrls"].TTimer).FTag - 1].GetTop() + 15);
    };
  });
  this.Form1 = null;
});
rtl.module("program",["System","System.Classes","Vcl.Forms","Vcl.Controls","Vcl.Graphics","Vcl.ExtCtrls","Vcl.StdCtrls","Vcl.ComCtrls","SpaceInvaders_u"],function () {
  "use strict";
  var $mod = this;
  this.Apply = function (h, s) {
    Object.assign(h, JSON.parse(s));
  };
  this.Build = function () {
    var f = null;
    pas.SpaceInvaders_u.Form1 = pas.SpaceInvaders_u.TForm1.$create("Create$1",[null]);
    f = pas.SpaceInvaders_u.Form1;
    f.SetWidth(502);
    f.SetHeight(515);
    f.OnActivate = rtl.createCallback(f,"FormActivate");
    f.OnKeyPress = rtl.createCallback(f,"FormKeyPress");
    f.PcGame = pas["Vcl.ComCtrls"].TPageControl.$create("Create$1",[f]);
    f.PcGame.Name = "PcGame";
    f.PcGame.SetLeft(0);
    f.PcGame.SetTop(-22);
    f.PcGame.SetWidth(502);
    f.PcGame.SetHeight(541);
    f.PcGame.SetParent(f);
    f.tsWc = pas["Vcl.ComCtrls"].TTabSheet.$create("Create$1",[f]);
    f.tsWc.Name = "tsWc";
    f.tsWc.SetLeft(4);
    f.tsWc.SetTop(24);
    f.tsWc.SetWidth(494);
    f.tsWc.SetHeight(513);
    f.tsWc.SetParent(f.PcGame);
    f.imgWc = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[f]);
    f.imgWc.Name = "imgWc";
    f.imgWc.SetLeft(0);
    f.imgWc.SetTop(0);
    f.imgWc.SetWidth(494);
    f.imgWc.SetHeight(420);
    f.imgWc.SetParent(f.tsWc);
    $mod.Apply(f.imgWc.H,'{"pic": "dfm_imgwc", "stretch": true}');
    f.Panel1 = pas["Vcl.ExtCtrls"].TPanel.$create("Create$1",[f]);
    f.Panel1.Name = "Panel1";
    f.Panel1.SetLeft(0);
    f.Panel1.SetTop(420);
    f.Panel1.SetWidth(494);
    f.Panel1.SetHeight(89);
    f.Panel1.SetParent(f.tsWc);
    $mod.Apply(f.Panel1.H,'{"color": 8421504}');
    f.Button1 = pas["Vcl.StdCtrls"].TButton.$create("Create$1",[f]);
    f.Button1.Name = "Button1";
    f.Button1.SetLeft(152);
    f.Button1.SetTop(5);
    f.Button1.SetWidth(182);
    f.Button1.SetHeight(80);
    f.Button1.SetParent(f.Panel1);
    $mod.Apply(f.Button1.H,'{"text": "Play", "fontPx": 35, "fontName": "Arial Narrow", "fontColor": 0, "bold": true}');
    f.Button1.OnClick = rtl.createCallback(f,"Button1Click");
    f.tsDifficulty = pas["Vcl.ComCtrls"].TTabSheet.$create("Create$1",[f]);
    f.tsDifficulty.Name = "tsDifficulty";
    f.tsDifficulty.SetLeft(4);
    f.tsDifficulty.SetTop(24);
    f.tsDifficulty.SetWidth(494);
    f.tsDifficulty.SetHeight(513);
    f.tsDifficulty.SetParent(f.PcGame);
    f.Image1 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[f]);
    f.Image1.Name = "Image1";
    f.Image1.SetLeft(0);
    f.Image1.SetTop(0);
    f.Image1.SetWidth(494);
    f.Image1.SetHeight(510);
    f.Image1.SetParent(f.tsDifficulty);
    $mod.Apply(f.Image1.H,'{"pic": "dfm_image1", "stretch": true}');
    f.imge = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[f]);
    f.imge.Name = "imge";
    f.imge.SetLeft(102);
    f.imge.SetTop(176);
    f.imge.SetWidth(278);
    f.imge.SetHeight(60);
    f.imge.SetParent(f.tsDifficulty);
    $mod.Apply(f.imge.H,'{"stretch": true}');
    f.imge.OnClick = rtl.createCallback(f,"lbleasyClick");
    f.imgm = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[f]);
    f.imgm.Name = "imgm";
    f.imgm.SetLeft(103);
    f.imgm.SetTop(248);
    f.imgm.SetWidth(277);
    f.imgm.SetHeight(60);
    f.imgm.SetParent(f.tsDifficulty);
    $mod.Apply(f.imgm.H,'{"stretch": true}');
    f.imgm.OnClick = rtl.createCallback(f,"lblmediumClick");
    f.imgh = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[f]);
    f.imgh.Name = "imgh";
    f.imgh.SetLeft(105);
    f.imgh.SetTop(317);
    f.imgh.SetWidth(279);
    f.imgh.SetHeight(60);
    f.imgh.SetParent(f.tsDifficulty);
    $mod.Apply(f.imgh.H,'{"stretch": true}');
    f.imgh.OnClick = rtl.createCallback(f,"imghClick");
    f.lbleasy = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[f]);
    f.lbleasy.Name = "lbleasy";
    f.lbleasy.SetLeft(192);
    f.lbleasy.SetTop(184);
    f.lbleasy.SetWidth(97);
    f.lbleasy.SetHeight(50);
    f.lbleasy.SetParent(f.tsDifficulty);
    $mod.Apply(f.lbleasy.H,'{"text": "Easy", "fontPx": 37, "fontName": "Arial", "fontColor": 0, "italic": true, "autosize": false}');
    f.lbleasy.OnClick = rtl.createCallback(f,"lbleasyClick");
    f.lblmedium = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[f]);
    f.lblmedium.Name = "lblmedium";
    f.lblmedium.SetLeft(176);
    f.lblmedium.SetTop(255);
    f.lblmedium.SetWidth(131);
    f.lblmedium.SetHeight(42);
    f.lblmedium.SetParent(f.tsDifficulty);
    $mod.Apply(f.lblmedium.H,'{"text": "Medium", "fontPx": 37, "fontName": "Arial", "fontColor": 0, "underline": true}');
    f.lblmedium.OnClick = rtl.createCallback(f,"lblmediumClick");
    f.lblhard = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[f]);
    f.lblhard.Name = "lblhard";
    f.lblhard.SetLeft(209);
    f.lblhard.SetTop(323);
    f.lblhard.SetWidth(70);
    f.lblhard.SetHeight(43);
    f.lblhard.SetParent(f.tsDifficulty);
    $mod.Apply(f.lblhard.H,'{"text": "Hard", "fontPx": 37, "fontName": "Arial Narrow", "fontColor": 0, "bold": true}');
    f.lblhard.OnClick = rtl.createCallback(f,"imghClick");
    f.tsgame = pas["Vcl.ComCtrls"].TTabSheet.$create("Create$1",[f]);
    f.tsgame.Name = "tsgame";
    f.tsgame.SetLeft(4);
    f.tsgame.SetTop(24);
    f.tsgame.SetWidth(494);
    f.tsgame.SetHeight(513);
    f.tsgame.SetParent(f.PcGame);
    f.pnlgame = pas["Vcl.ExtCtrls"].TPanel.$create("Create$1",[f]);
    f.pnlgame.Name = "pnlgame";
    f.pnlgame.SetLeft(-4);
    f.pnlgame.SetTop(0);
    f.pnlgame.SetWidth(538);
    f.pnlgame.SetHeight(541);
    f.pnlgame.SetParent(f.tsgame);
    f.pnlgame.OnClick = rtl.createCallback(f,"pnlgameClick");
    f.pnlgame.OnMouseDown = rtl.createCallback(f,"pnlgameMouseDown");
    f.pnlgame.OnMouseUp = rtl.createCallback(f,"pnlgameMouseUp");
    f.imgbullet = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[f]);
    f.imgbullet.Name = "imgbullet";
    f.imgbullet.SetLeft(277);
    f.imgbullet.SetTop(403);
    f.imgbullet.SetWidth(40);
    f.imgbullet.SetHeight(40);
    f.imgbullet.SetParent(f.pnlgame);
    $mod.Apply(f.imgbullet.H,'{"stretch": true}');
    f.imgghost = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[f]);
    f.imgghost.Name = "imgghost";
    f.imgghost.SetLeft(441);
    f.imgghost.SetTop(8);
    f.imgghost.SetWidth(45);
    f.imgghost.SetHeight(30);
    f.imgghost.SetParent(f.pnlgame);
    $mod.Apply(f.imgghost.H,'{"pic": "dfm_imgghost", "stretch": true, "proportional": true}');
    f.Image2 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[f]);
    f.Image2.Name = "Image2";
    f.Image2.SetLeft(141);
    f.Image2.SetTop(360);
    f.Image2.SetWidth(105);
    f.Image2.SetHeight(105);
    f.Image2.SetParent(f.pnlgame);
    f.img1 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[f]);
    f.img1.Name = "img1";
    f.img1.SetLeft(428);
    f.img1.SetTop(115);
    f.img1.SetWidth(30);
    f.img1.SetHeight(30);
    f.img1.SetParent(f.pnlgame);
    f.img2 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[f]);
    f.img2.Name = "img2";
    f.img2.SetLeft(4);
    f.img2.SetTop(-28);
    f.img2.SetWidth(494);
    f.img2.SetHeight(600);
    f.img2.SetParent(f.pnlgame);
    $mod.Apply(f.img2.H,'{"pic": "dfm_img2", "stretch": true}');
    f.img2.OnMouseDown = rtl.createCallback(f,"pnlgameMouseDown");
    f.img2.OnMouseUp = rtl.createCallback(f,"pnlgameMouseUp");
    f.imgboss = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[f]);
    f.imgboss.Name = "imgboss";
    f.imgboss.SetLeft(93);
    f.imgboss.SetTop(124);
    f.imgboss.SetWidth(329);
    f.imgboss.SetHeight(151);
    f.imgboss.SetParent(f.pnlgame);
    $mod.Apply(f.imgboss.H,'{"pic": "dfm_imgboss", "stretch": true, "proportional": true, "visible": false}');
    f.imgplayer = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[f]);
    f.imgplayer.Name = "imgplayer";
    f.imgplayer.SetLeft(228);
    f.imgplayer.SetTop(443);
    f.imgplayer.SetWidth(62);
    f.imgplayer.SetHeight(67);
    f.imgplayer.SetParent(f.pnlgame);
    $mod.Apply(f.imgplayer.H,'{"pic": "dfm_imgplayer", "stretch": true, "proportional": true}');
    f.imgplayer.SetTag(1000);
    f.imgplayer.OnMouseDown = rtl.createCallback(f,"pnlgameMouseDown");
    f.imgplayer.OnMouseUp = rtl.createCallback(f,"pnlgameMouseUp");
    f.imgplayerhb1 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[f]);
    f.imgplayerhb1.Name = "imgplayerhb1";
    f.imgplayerhb1.SetLeft(228);
    f.imgplayerhb1.SetTop(471);
    f.imgplayerhb1.SetWidth(62);
    f.imgplayerhb1.SetHeight(39);
    f.imgplayerhb1.SetParent(f.pnlgame);
    $mod.Apply(f.imgplayerhb1.H,'{"stretch": true, "center": true}');
    f.imgplayerhb2 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[f]);
    f.imgplayerhb2.Name = "imgplayerhb2";
    f.imgplayerhb2.SetLeft(252);
    f.imgplayerhb2.SetTop(446);
    f.imgplayerhb2.SetWidth(15);
    f.imgplayerhb2.SetHeight(27);
    f.imgplayerhb2.SetParent(f.pnlgame);
    $mod.Apply(f.imgplayerhb2.H,'{"stretch": true, "center": true}');
    f.imgBossLefthb2 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[f]);
    f.imgBossLefthb2.Name = "imgBossLefthb2";
    f.imgBossLefthb2.SetLeft(128);
    f.imgBossLefthb2.SetTop(234);
    f.imgBossLefthb2.SetWidth(57);
    f.imgBossLefthb2.SetHeight(23);
    f.imgBossLefthb2.SetParent(f.pnlgame);
    $mod.Apply(f.imgBossLefthb2.H,'{"pic": "dfm_imgbosslefthb2", "visible": false}');
    f.imgbossLefthb1 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[f]);
    f.imgbossLefthb1.Name = "imgbossLefthb1";
    f.imgbossLefthb1.SetLeft(145);
    f.imgbossLefthb1.SetTop(256);
    f.imgbossLefthb1.SetWidth(22);
    f.imgbossLefthb1.SetHeight(19);
    f.imgbossLefthb1.SetParent(f.pnlgame);
    $mod.Apply(f.imgbossLefthb1.H,'{"pic": "dfm_imgbosslefthb1", "visible": false}');
    f.imgBossRighthb2 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[f]);
    f.imgBossRighthb2.Name = "imgBossRighthb2";
    f.imgBossRighthb2.SetLeft(328);
    f.imgBossRighthb2.SetTop(234);
    f.imgBossRighthb2.SetWidth(57);
    f.imgBossRighthb2.SetHeight(23);
    f.imgBossRighthb2.SetParent(f.pnlgame);
    $mod.Apply(f.imgBossRighthb2.H,'{"pic": "dfm_imgbossrighthb2", "visible": false}');
    f.imgbossRighthb1 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[f]);
    f.imgbossRighthb1.Name = "imgbossRighthb1";
    f.imgbossRighthb1.SetLeft(347);
    f.imgbossRighthb1.SetTop(256);
    f.imgbossRighthb1.SetWidth(22);
    f.imgbossRighthb1.SetHeight(19);
    f.imgbossRighthb1.SetParent(f.pnlgame);
    $mod.Apply(f.imgbossRighthb1.H,'{"pic": "dfm_imgbossrighthb1", "visible": false}');
    f.imgbossMain2 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[f]);
    f.imgbossMain2.Name = "imgbossMain2";
    f.imgbossMain2.SetLeft(228);
    f.imgbossMain2.SetTop(234);
    f.imgbossMain2.SetWidth(60);
    f.imgbossMain2.SetHeight(26);
    f.imgbossMain2.SetParent(f.pnlgame);
    $mod.Apply(f.imgbossMain2.H,'{"pic": "dfm_imgbossmain2", "visible": false}');
    f.imgbossMain1 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[f]);
    f.imgbossMain1.Name = "imgbossMain1";
    f.imgbossMain1.SetLeft(246);
    f.imgbossMain1.SetTop(258);
    f.imgbossMain1.SetWidth(25);
    f.imgbossMain1.SetHeight(7);
    f.imgbossMain1.SetParent(f.pnlgame);
    $mod.Apply(f.imgbossMain1.H,'{"pic": "dfm_imgbossmain1", "visible": false}');
    f.imgbossMain4 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[f]);
    f.imgbossMain4.Name = "imgbossMain4";
    f.imgbossMain4.SetLeft(110);
    f.imgbossMain4.SetTop(176);
    f.imgbossMain4.SetWidth(294);
    f.imgbossMain4.SetHeight(41);
    f.imgbossMain4.SetParent(f.pnlgame);
    $mod.Apply(f.imgbossMain4.H,'{"pic": "dfm_imgbossmain4", "visible": false}');
    f.imgbossMain5 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[f]);
    f.imgbossMain5.Name = "imgbossMain5";
    f.imgbossMain5.SetLeft(192);
    f.imgbossMain5.SetTop(124);
    f.imgbossMain5.SetWidth(132);
    f.imgbossMain5.SetHeight(53);
    f.imgbossMain5.SetParent(f.pnlgame);
    $mod.Apply(f.imgbossMain5.H,'{"pic": "dfm_imgbossmain5", "visible": false}');
    f.imgbossMain3 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[f]);
    f.imgbossMain3.Name = "imgbossMain3";
    f.imgbossMain3.SetLeft(93);
    f.imgbossMain3.SetTop(216);
    f.imgbossMain3.SetWidth(329);
    f.imgbossMain3.SetHeight(20);
    f.imgbossMain3.SetParent(f.pnlgame);
    $mod.Apply(f.imgbossMain3.H,'{"pic": "dfm_imgbossmain3", "visible": false}');
    f.lblBoss = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[f]);
    f.lblBoss.Name = "lblBoss";
    f.lblBoss.SetLeft(56);
    f.lblBoss.SetTop(66);
    f.lblBoss.SetWidth(394);
    f.lblBoss.SetHeight(30);
    f.lblBoss.SetParent(f.pnlgame);
    $mod.Apply(f.lblBoss.H,'{"text": "DOGCATINATOR", "fontPx": 21, "fontName": "Arial", "fontColor": 255, "bold": true, "autosize": false, "center": true}');
    f.img3 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[f]);
    f.img3.Name = "img3";
    f.img3.SetLeft(330);
    f.img3.SetTop(-45);
    f.img3.SetWidth(105);
    f.img3.SetHeight(105);
    f.img3.SetParent(f.pnlgame);
    f.pbmainhealth = pas["Vcl.ComCtrls"].TProgressBar.$create("Create$1",[f]);
    f.pbmainhealth.Name = "pbmainhealth";
    f.pbmainhealth.SetLeft(56);
    f.pbmainhealth.SetTop(89);
    f.pbmainhealth.SetWidth(394);
    f.pbmainhealth.SetHeight(30);
    f.pbmainhealth.SetParent(f.pnlgame);
    $mod.Apply(f.pbmainhealth.H,'{"visible": false, "position": 100}');
    f.Panel2 = pas["Vcl.ExtCtrls"].TPanel.$create("Create$1",[f]);
    f.Panel2.Name = "Panel2";
    f.Panel2.SetLeft(0);
    f.Panel2.SetTop(-18);
    f.Panel2.SetWidth(534);
    f.Panel2.SetHeight(84);
    f.Panel2.SetParent(f.pnlgame);
    $mod.Apply(f.Panel2.H,'{"color": 5789784}');
    f.Label1 = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[f]);
    f.Label1.Name = "Label1";
    f.Label1.SetLeft(204);
    f.Label1.SetTop(19);
    f.Label1.SetWidth(86);
    f.Label1.SetHeight(32);
    f.Label1.SetParent(f.Panel2);
    $mod.Apply(f.Label1.H,'{"text": "Score:", "fontPx": 27, "fontName": "Arial", "fontColor": 16776960, "bold": true}');
    f.Label2 = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[f]);
    f.Label2.Name = "Label2";
    f.Label2.SetLeft(13);
    f.Label2.SetTop(27);
    f.Label2.SetWidth(110);
    f.Label2.SetHeight(24);
    f.Label2.SetParent(f.Panel2);
    $mod.Apply(f.Label2.H,'{"text": "High Score", "fontPx": 21, "fontName": "Arial", "fontColor": 16777215, "bold": true}');
    f.Label3 = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[f]);
    f.Label3.Name = "Label3";
    f.Label3.SetLeft(17);
    f.Label3.SetTop(47);
    f.Label3.SetWidth(100);
    f.Label3.SetHeight(23);
    f.Label3.SetParent(f.Panel2);
    $mod.Apply(f.Label3.H,'{"text": "XXXXXXXXXX", "fontPx": 19, "fontName": "Arial Narrow", "fontColor": 255, "bold": true}');
    f.lblscore = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[f]);
    f.lblscore.Name = "lblscore";
    f.lblscore.SetLeft(201);
    f.lblscore.SetTop(57);
    f.lblscore.SetWidth(91);
    f.lblscore.SetHeight(22);
    f.lblscore.SetParent(f.Panel2);
    $mod.Apply(f.lblscore.H,'{"text": "XXXXXXX", "fontPx": 19, "fontName": "Arial", "fontColor": 65535, "bold": true, "autosize": false, "center": true, "middle": true}');
    f.Label5 = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[f]);
    f.Label5.Name = "Label5";
    f.Label5.SetLeft(393);
    f.Label5.SetTop(12);
    f.Label5.SetWidth(57);
    f.Label5.SetHeight(31);
    f.Label5.SetParent(f.Panel2);
    $mod.Apply(f.Label5.H,'{"text": "Lives:", "fontPx": 27, "fontName": "Arial Narrow", "fontColor": 255}');
    f.imgheart1 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[f]);
    f.imgheart1.Name = "imgheart1";
    f.imgheart1.SetLeft(362);
    f.imgheart1.SetTop(44);
    f.imgheart1.SetWidth(40);
    f.imgheart1.SetHeight(40);
    f.imgheart1.SetParent(f.Panel2);
    $mod.Apply(f.imgheart1.H,'{"pic": "dfm_imgheart1", "stretch": true}');
    f.imgheart2 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[f]);
    f.imgheart2.Name = "imgheart2";
    f.imgheart2.SetLeft(402);
    f.imgheart2.SetTop(43);
    f.imgheart2.SetWidth(40);
    f.imgheart2.SetHeight(40);
    f.imgheart2.SetParent(f.Panel2);
    $mod.Apply(f.imgheart2.H,'{"pic": "dfm_imgheart2", "stretch": true}');
    f.imgheart3 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[f]);
    f.imgheart3.Name = "imgheart3";
    f.imgheart3.SetLeft(442);
    f.imgheart3.SetTop(43);
    f.imgheart3.SetWidth(40);
    f.imgheart3.SetHeight(40);
    f.imgheart3.SetParent(f.Panel2);
    $mod.Apply(f.imgheart3.H,'{"pic": "dfm_imgheart3", "stretch": true}');
    f.lbl1 = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[f]);
    f.lbl1.Name = "lbl1";
    f.lbl1.SetLeft(298);
    f.lbl1.SetTop(32);
    f.lbl1.SetWidth(26);
    f.lbl1.SetHeight(19);
    f.lbl1.SetParent(f.Panel2);
    $mod.Apply(f.lbl1.H,'{"text": "lbl1", "fontPx": 16, "fontName": "Tahoma", "fontColor": 65535}');
    f.pblefthealth = pas["Vcl.ComCtrls"].TProgressBar.$create("Create$1",[f]);
    f.pblefthealth.Name = "pblefthealth";
    f.pblefthealth.SetLeft(128);
    f.pblefthealth.SetTop(263);
    f.pblefthealth.SetWidth(57);
    f.pblefthealth.SetHeight(17);
    f.pblefthealth.SetParent(f.pnlgame);
    $mod.Apply(f.pblefthealth.H,'{"visible": false, "position": 100}');
    f.pbrighthealth = pas["Vcl.ComCtrls"].TProgressBar.$create("Create$1",[f]);
    f.pbrighthealth.Name = "pbrighthealth";
    f.pbrighthealth.SetLeft(328);
    f.pbrighthealth.SetTop(263);
    f.pbrighthealth.SetWidth(57);
    f.pbrighthealth.SetHeight(17);
    f.pbrighthealth.SetParent(f.pnlgame);
    $mod.Apply(f.pbrighthealth.H,'{"visible": false, "position": 100}');
    f.PcGame.SetActivePage(f.tsgame);
    f.tmrmoveAliens = pas["Vcl.ExtCtrls"].TTimer.$create("Create$1",[f]);
    f.tmrmoveAliens.Name = "tmrmoveAliens";
    f.tmrmoveAliens.SetEnabled(false);
    f.tmrmoveAliens.SetInterval(50);
    f.tmrmoveAliens.OnTimer = rtl.createCallback(f,"tmrmoveAliensTimer");
    f.tmrshoot = pas["Vcl.ExtCtrls"].TTimer.$create("Create$1",[f]);
    f.tmrshoot.Name = "tmrshoot";
    f.tmrshoot.SetEnabled(false);
    f.tmrshoot.SetInterval(550);
    f.tmrshoot.OnTimer = rtl.createCallback(f,"tmrshootTimer");
    f.tmrplayerbulletmovement = pas["Vcl.ExtCtrls"].TTimer.$create("Create$1",[f]);
    f.tmrplayerbulletmovement.Name = "tmrplayerbulletmovement";
    f.tmrplayerbulletmovement.SetEnabled(false);
    f.tmrplayerbulletmovement.SetInterval(15);
    f.tmrplayerbulletmovement.OnTimer = rtl.createCallback(f,"tmrplayerbulletmovementTimer");
    f.tmrBulletkills = pas["Vcl.ExtCtrls"].TTimer.$create("Create$1",[f]);
    f.tmrBulletkills.Name = "tmrBulletkills";
    f.tmrBulletkills.SetEnabled(true);
    f.tmrBulletkills.SetInterval(100);
    f.tmrBulletkills.OnTimer = rtl.createCallback(f,"tmrBulletkillsTimer");
    f.tmrAlienHit = pas["Vcl.ExtCtrls"].TTimer.$create("Create$1",[f]);
    f.tmrAlienHit.Name = "tmrAlienHit";
    f.tmrAlienHit.SetEnabled(true);
    f.tmrAlienHit.SetInterval(100);
    f.tmrAlienHit.OnTimer = rtl.createCallback(f,"tmrAlienHitTimer");
    f.tmrExplosion = pas["Vcl.ExtCtrls"].TTimer.$create("Create$1",[f]);
    f.tmrExplosion.Name = "tmrExplosion";
    f.tmrExplosion.SetEnabled(false);
    f.tmrExplosion.SetInterval(20);
    f.tmrExplosion.OnTimer = rtl.createCallback(f,"tmrExplosionTimer");
    f.tmrAlienShoot = pas["Vcl.ExtCtrls"].TTimer.$create("Create$1",[f]);
    f.tmrAlienShoot.Name = "tmrAlienShoot";
    f.tmrAlienShoot.SetEnabled(false);
    f.tmrAlienShoot.SetInterval(300);
    f.tmrAlienShoot.OnTimer = rtl.createCallback(f,"tmrAlienShootTimer");
    f.tmrmovealienbullets = pas["Vcl.ExtCtrls"].TTimer.$create("Create$1",[f]);
    f.tmrmovealienbullets.Name = "tmrmovealienbullets";
    f.tmrmovealienbullets.SetEnabled(true);
    f.tmrmovealienbullets.SetInterval(20);
    f.tmrmovealienbullets.OnTimer = rtl.createCallback(f,"tmrmovealienbulletsTimer");
    f.tmrPowerups = pas["Vcl.ExtCtrls"].TTimer.$create("Create$1",[f]);
    f.tmrPowerups.Name = "tmrPowerups";
    f.tmrPowerups.SetEnabled(false);
    f.tmrPowerups.SetInterval(20000);
    f.tmrPowerups.OnTimer = rtl.createCallback(f,"tmrPowerupsTimer");
    f.tmrdespawnPowerup = pas["Vcl.ExtCtrls"].TTimer.$create("Create$1",[f]);
    f.tmrdespawnPowerup.Name = "tmrdespawnPowerup";
    f.tmrdespawnPowerup.SetEnabled(false);
    f.tmrdespawnPowerup.SetInterval(5000);
    f.tmrdespawnPowerup.OnTimer = rtl.createCallback(f,"tmrdespawnPowerupTimer");
    f.tmrHits = pas["Vcl.ExtCtrls"].TTimer.$create("Create$1",[f]);
    f.tmrHits.Name = "tmrHits";
    f.tmrHits.SetEnabled(true);
    f.tmrHits.SetInterval(30);
    f.tmrHits.OnTimer = rtl.createCallback(f,"tmrHitsTimer");
    f.tmrBossMove = pas["Vcl.ExtCtrls"].TTimer.$create("Create$1",[f]);
    f.tmrBossMove.Name = "tmrBossMove";
    f.tmrBossMove.SetEnabled(false);
    f.tmrBossMove.SetInterval(50);
    f.tmrBossMove.OnTimer = rtl.createCallback(f,"tmrBossMoveTimer");
    f.tmrBossHit = pas["Vcl.ExtCtrls"].TTimer.$create("Create$1",[f]);
    f.tmrBossHit.Name = "tmrBossHit";
    f.tmrBossHit.SetEnabled(false);
    f.tmrBossHit.SetInterval(61);
    f.tmrBossHit.OnTimer = rtl.createCallback(f,"tmrBossHitTimer");
    f.tmrprogresshideLeft = pas["Vcl.ExtCtrls"].TTimer.$create("Create$1",[f]);
    f.tmrprogresshideLeft.Name = "tmrprogresshideLeft";
    f.tmrprogresshideLeft.SetEnabled(false);
    f.tmrprogresshideLeft.SetInterval(2000);
    f.tmrprogresshideLeft.OnTimer = rtl.createCallback(f,"tmrprogresshideLeftTimer");
    f.tmrprogresshideright = pas["Vcl.ExtCtrls"].TTimer.$create("Create$1",[f]);
    f.tmrprogresshideright.Name = "tmrprogresshideright";
    f.tmrprogresshideright.SetEnabled(false);
    f.tmrprogresshideright.SetInterval(2000);
    f.tmrprogresshideright.OnTimer = rtl.createCallback(f,"tmrprogresshiderightTimer");
    f.tmrBossSpecialattack = pas["Vcl.ExtCtrls"].TTimer.$create("Create$1",[f]);
    f.tmrBossSpecialattack.Name = "tmrBossSpecialattack";
    f.tmrBossSpecialattack.SetEnabled(false);
    f.tmrBossSpecialattack.SetInterval(3000);
    f.tmrBossSpecialattack.OnTimer = rtl.createCallback(f,"tmrBossSpecialattackTimer");
    f.tmrMoveBossGoons = pas["Vcl.ExtCtrls"].TTimer.$create("Create$1",[f]);
    f.tmrMoveBossGoons.Name = "tmrMoveBossGoons";
    f.tmrMoveBossGoons.SetEnabled(false);
    f.tmrMoveBossGoons.SetInterval(75);
    f.tmrMoveBossGoons.OnTimer = rtl.createCallback(f,"tmrMoveBossGoonsTimer");
    f.tmrBossGoonKills = pas["Vcl.ExtCtrls"].TTimer.$create("Create$1",[f]);
    f.tmrBossGoonKills.Name = "tmrBossGoonKills";
    f.tmrBossGoonKills.SetEnabled(true);
    f.tmrBossGoonKills.SetInterval(300);
    f.tmrGoonsHIt = pas["Vcl.ExtCtrls"].TTimer.$create("Create$1",[f]);
    f.tmrGoonsHIt.Name = "tmrGoonsHIt";
    f.tmrGoonsHIt.SetEnabled(false);
    f.tmrGoonsHIt.SetInterval(30);
    f.tmrGoonsHIt.OnTimer = rtl.createCallback(f,"tmrGoonsHItTimer");
    f.tmrGoonsKill = pas["Vcl.ExtCtrls"].TTimer.$create("Create$1",[f]);
    f.tmrGoonsKill.Name = "tmrGoonsKill";
    f.tmrGoonsKill.SetEnabled(true);
    f.tmrGoonsKill.SetInterval(150);
    f.tmrGoonsKill.OnTimer = rtl.createCallback(f,"tmrGoonsKillTimer");
    f.tmrMoveGoonBullets = pas["Vcl.ExtCtrls"].TTimer.$create("Create$1",[f]);
    f.tmrMoveGoonBullets.Name = "tmrMoveGoonBullets";
    f.tmrMoveGoonBullets.SetEnabled(false);
    f.tmrMoveGoonBullets.SetInterval(20);
    f.tmrMoveGoonBullets.OnTimer = rtl.createCallback(f,"tmrMoveGoonBulletsTimer");
    f.tmrkillgoonbullets = pas["Vcl.ExtCtrls"].TTimer.$create("Create$1",[f]);
    f.tmrkillgoonbullets.Name = "tmrkillgoonbullets";
    f.tmrkillgoonbullets.SetEnabled(false);
    f.tmrkillgoonbullets.SetInterval(50);
    f.tmrkillgoonbullets.OnTimer = rtl.createCallback(f,"tmrkillgoonbulletsTimer");
  };
  $mod.$main = function () {
    $mod.Build();
    window.FORM = pas['SpaceInvaders_u'].Form1;
  };
});
