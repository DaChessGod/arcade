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
  $mod.$init = function () {
    rtl.exitcode = 0;
  };
});
rtl.module("System.Classes",["System"],function () {
  "use strict";
  var $mod = this;
  this.TShiftState$a = {"0": "ssShift", ssShift: 0, "1": "ssAlt", ssAlt: 1, "2": "ssCtrl", ssCtrl: 2};
  this.$rtti.$Enum("TShiftState$a",{minvalue: 0, maxvalue: 2, ordtype: 1, enumtype: this.TShiftState$a});
  this.$rtti.$Set("TShiftState",{comptype: this.$rtti["TShiftState$a"]});
  rtl.createClass(this,"TComponent",pas.System.TObject,function () {
    this.$init = function () {
      pas.System.TObject.$init.call(this);
      this.FNames = [];
      this.FList = [];
      this.Name = "";
    };
    this.$final = function () {
      this.FNames = undefined;
      this.FList = undefined;
      pas.System.TObject.$final.call(this);
    };
    this.Create$1 = function (AOwner, AName) {
      var n = 0;
      this.Name = AName;
      if (AOwner !== null) {
        n = rtl.length(AOwner.FList);
        AOwner.FList = rtl.arraySetLength(AOwner.FList,null,n + 1);
        AOwner.FNames = rtl.arraySetLength(AOwner.FNames,"",n + 1);
        AOwner.FList[n] = this;
        AOwner.FNames[n] = AName;
      };
      return this;
    };
    this.FindComponent = function (AName) {
      var Result = null;
      var i = 0;
      for (var $l = 0, $end = rtl.length(this.FList) - 1; $l <= $end; $l++) {
        i = $l;
        if (this.FNames[i] === AName) return this.FList[i];
      };
      Result = null;
      return Result;
    };
  });
});
rtl.module("Vcl.Graphics",["System"],function () {
  "use strict";
  var $mod = this;
  this.clLime = 0xFF00;
  rtl.createClass(this,"TPicture",pas.System.TObject,function () {
    this.$init = function () {
      pas.System.TObject.$init.call(this);
      this.Owner = "";
    };
    this.LoadFromFile = function (f) {
      var o = "";
      o = this.Owner;
      VCL.load(o, f);
    };
  });
  rtl.createClass(this,"TBrush",pas.System.TObject,function () {
    this.$init = function () {
      pas.System.TObject.$init.call(this);
      this.Color = 0;
    };
  });
  rtl.createClass(this,"TCanvas",pas.System.TObject,function () {
    this.GetPixel = function (x, y) {
      var Result = 0;
      return VCL.pixel(x, y);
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
    this.GetW = function () {
      var Result = 0;
      Result = this.Right - this.Left;
      return Result;
    };
    this.GetH = function () {
      var Result = 0;
      Result = this.Bottom - this.Top;
      return Result;
    };
    this.SetW = function (v) {
      this.Right = this.Left + v;
    };
    this.SetH = function (v) {
      this.Bottom = this.Top + v;
    };
    this.IntersectsWith = function (R) {
      var Result = false;
      Result = (this.Left < R.Right) && (this.Right > R.Left) && (this.Top < R.Bottom) && (this.Bottom > R.Top);
      return Result;
    };
  });
  this.GetGValue = function (c) {
    var Result = 0;
    Result = (c >>> 8) & 0xFF;
    return Result;
  };
});
rtl.module("Vcl.Controls",["System","System.Classes","Winapi.Windows","Vcl.Graphics"],function () {
  "use strict";
  var $mod = this;
  var $impl = $mod.$impl;
  rtl.createClass(this,"TControl",pas["System.Classes"].TComponent,function () {
    this.$init = function () {
      pas["System.Classes"].TComponent.$init.call(this);
      this.FLeft = 0;
      this.FTop = 0;
      this.FWidth = 0;
      this.FHeight = 0;
      this.FVisible = false;
      this.FEnabled = false;
      this.FColor = 0;
      this.FCaption = "";
    };
    this.SetLeft = function (v) {
      this.FLeft = v;
      $impl.Put(this.Name,"x",v);
    };
    this.SetTop = function (v) {
      this.FTop = v;
      $impl.Put(this.Name,"y",v);
    };
    this.SetHeight = function (v) {
      this.FHeight = v;
      $impl.Put(this.Name,"h",v);
    };
    this.SetVisible = function (v) {
      this.FVisible = v;
      $impl.Put(this.Name,"visible",v + 0);
    };
    this.SetEnabled = function (v) {
      this.FEnabled = v;
      $impl.Put(this.Name,"enabled",v + 0);
    };
    this.SetColor = function (v) {
      this.FColor = v;
      $impl.Put(this.Name,"color",v);
    };
    this.SetCaption = function (v) {
      this.FCaption = v;
      VCL.caption(this.Name, v);
    };
    this.GetBounds = function () {
      var Result = pas["Winapi.Windows"].TRect.$new();
      Result.Left = this.FLeft;
      Result.Top = this.FTop;
      Result.Right = this.FLeft + this.FWidth;
      Result.Bottom = this.FTop + this.FHeight;
      return Result;
    };
    this.Init = function (L, T, W, H) {
      this.FLeft = L;
      this.FTop = T;
      this.FWidth = W;
      this.FHeight = H;
      this.FVisible = true;
      this.FEnabled = true;
      VCL.reg(this.Name, L, T, W, H);
    };
    this.SetFocus = function () {
      VCL.focus(this.Name);
    };
  });
  $mod.$implcode = function () {
    $impl.Put = function (n, k, v) {
      VCL.set(n, k, v);
    };
  };
},[]);
rtl.module("Vcl.Forms",["System","System.Classes","Vcl.Graphics","Vcl.Controls"],function () {
  "use strict";
  var $mod = this;
  rtl.createClass(this,"TForm",pas["System.Classes"].TComponent,function () {
    this.$init = function () {
      pas["System.Classes"].TComponent.$init.call(this);
      this.KeyPreview = false;
      this.Canvas = null;
      this.OnActivate = null;
      this.OnKeyPress = null;
      this.OnKeyUp = null;
    };
    this.$final = function () {
      this.Canvas = undefined;
      this.OnActivate = undefined;
      this.OnKeyPress = undefined;
      this.OnKeyUp = undefined;
      pas["System.Classes"].TComponent.$final.call(this);
    };
    this.Create$1 = function (AOwner, AName) {
      pas["System.Classes"].TComponent.Create$1.call(this,AOwner,AName);
      this.Canvas = pas["Vcl.Graphics"].TCanvas.$create("Create");
      this.KeyPreview = true;
      return this;
    };
    this.Refresh = function () {
    };
  });
  rtl.createClass(this,"TApplication",pas.System.TObject,function () {
    this.Terminate = function () {
      VCL.terminate();
    };
  });
  this.Application = null;
  $mod.$init = function () {
    $mod.Application = $mod.TApplication.$create("Create");
  };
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
      if (v === null) VCL.load(this.Name, '');
    };
    this.Create$1 = function (AOwner, AName) {
      pas["System.Classes"].TComponent.Create$1.call(this,AOwner,AName);
      this.FPicture = pas["Vcl.Graphics"].TPicture.$create("Create");
      this.FPicture.Owner = AName;
      return this;
    };
  });
  rtl.createClass(this,"TPanel",pas["Vcl.Controls"].TControl,function () {
  });
  rtl.createClass(this,"TShape",pas["Vcl.Controls"].TControl,function () {
    this.$init = function () {
      pas["Vcl.Controls"].TControl.$init.call(this);
      this.Brush = null;
    };
    this.$final = function () {
      this.Brush = undefined;
      pas["Vcl.Controls"].TControl.$final.call(this);
    };
    this.Create$1 = function (AOwner, AName) {
      pas["System.Classes"].TComponent.Create$1.call(this,AOwner,AName);
      this.Brush = pas["Vcl.Graphics"].TBrush.$create("Create");
      return this;
    };
  });
  rtl.createClass(this,"TTimer",pas["System.Classes"].TComponent,function () {
    this.$init = function () {
      pas["System.Classes"].TComponent.$init.call(this);
      this.FEnabled = false;
      this.Interval = 0;
      this.OnTimer = null;
    };
    this.$final = function () {
      this.OnTimer = undefined;
      pas["System.Classes"].TComponent.$final.call(this);
    };
    this.SetEnabled = function (v) {
      if (v === this.FEnabled) return;
      this.FEnabled = v;
      VCL.timer(this, v);
    };
  });
});
rtl.module("Vcl.StdCtrls",["System","System.Classes","Vcl.Controls"],function () {
  "use strict";
  var $mod = this;
  rtl.createClass(this,"TButton",pas["Vcl.Controls"].TControl,function () {
    this.$init = function () {
      pas["Vcl.Controls"].TControl.$init.call(this);
      this.OnClick = null;
    };
    this.$final = function () {
      this.OnClick = undefined;
      pas["Vcl.Controls"].TControl.$final.call(this);
    };
  });
  rtl.createClass(this,"TLabel",pas["Vcl.Controls"].TControl,function () {
  });
});
rtl.module("Vcl.ComCtrls",["System","Vcl.Controls"],function () {
  "use strict";
  var $mod = this;
  this.TProgressBarState = {"0": "pbsNormal", pbsNormal: 0, "1": "pbsError", pbsError: 1, "2": "pbsPaused", pbsPaused: 2};
  rtl.createClass(this,"TProgressBar",pas["Vcl.Controls"].TControl,function () {
    this.$init = function () {
      pas["Vcl.Controls"].TControl.$init.call(this);
      this.FPosition = 0;
      this.FState = 0;
    };
    this.SetPosition = function (v) {
      this.FPosition = v;
      VCL.set(this.Name, 'position', v);
    };
    this.SetState = function (v) {
      var i = 0;
      this.FState = v;
      i = v;
      VCL.set(this.Name, 'state', i);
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
  this.LowerCase = function (s) {
    var Result = "";
    return s.toLowerCase();
    return Result;
  };
});
rtl.module("Vcl.Dialogs",["System"],function () {
  "use strict";
  var $mod = this;
  this.ShowMessage = function (s) {
    alert(s);
  };
});
rtl.module("JansenPacman3_u",["System","Winapi.Windows","System.SysUtils","System.Classes","Vcl.Graphics","Vcl.Controls","Vcl.Forms","Vcl.Dialogs","Vcl.ExtCtrls","Vcl.StdCtrls","Vcl.ComCtrls"],function () {
  "use strict";
  var $mod = this;
  rtl.createClass(this,"TForm1",pas["Vcl.Forms"].TForm,function () {
    this.$init = function () {
      pas["Vcl.Forms"].TForm.$init.call(this);
      this.Shape1 = null;
      this.food12 = null;
      this.food11 = null;
      this.food10 = null;
      this.food9 = null;
      this.food18 = null;
      this.food21 = null;
      this.food20 = null;
      this.food19 = null;
      this.food22 = null;
      this.food26 = null;
      this.food23 = null;
      this.food24 = null;
      this.food25 = null;
      this.food17 = null;
      this.food5 = null;
      this.food7 = null;
      this.food4 = null;
      this.food1 = null;
      this.food6 = null;
      this.food8 = null;
      this.food2 = null;
      this.food3 = null;
      this.food15 = null;
      this.food16 = null;
      this.food14 = null;
      this.imgbackground = null;
      this.food28 = null;
      this.imgplayer = null;
      this.Button1 = null;
      this.Button2 = null;
      this.Button3 = null;
      this.TmrFlyanimation = null;
      this.tmrmove = null;
      this.aquaghost = null;
      this.tmraquaanimation = null;
      this.lbleat = null;
      this.lblpoints = null;
      this.btnanimation = null;
      this.redghost = null;
      this.food13 = null;
      this.btnstart = null;
      this.tmrmove2 = null;
      this.pinkghost = null;
      this.tmrpinkanimation = null;
      this.tmrredanimation = null;
      this.orangeghost = null;
      this.tmrorangeanimation = null;
      this.pnllose = null;
      this.Label1 = null;
      this.Button4 = null;
      this.Image2 = null;
      this.Label2 = null;
      this.imgaquacheckpoint1 = null;
      this.imgaquacheckpoint2 = null;
      this.imgaquacheckpoint3 = null;
      this.imgaquacheckpoint4 = null;
      this.imgaquacheckpoint5 = null;
      this.imgaquacheckpoint6 = null;
      this.imgaquacheckpoint7 = null;
      this.imgaquacheckpoint8 = null;
      this.imgaquacheckpoint9 = null;
      this.imgaquacheckpoint10 = null;
      this.imgaquacheckpoint11 = null;
      this.imgaquacheckpoint12 = null;
      this.imgpinkcheckpoint1 = null;
      this.imgpinkcheckpoint2 = null;
      this.imgpinkcheckpoint3 = null;
      this.imgpinkcheckpoint4 = null;
      this.imgpinkcheckpoint5 = null;
      this.imgpinkcheckpoint6 = null;
      this.imgpinkcheckpoint7 = null;
      this.imgpinkcheckpoint8 = null;
      this.imgpinkcheckpoint9 = null;
      this.imgpinkcheckpoint10 = null;
      this.imgpinkcheckpoint11 = null;
      this.imgpinkcheckpoint12 = null;
      this.imgredcheckpoint1 = null;
      this.imgredcheckpoint2 = null;
      this.imgredcheckpoint3 = null;
      this.imgredcheckpoint4 = null;
      this.imgredcheckpoint5 = null;
      this.imgredcheckpoint6 = null;
      this.imgredcheckpoint7 = null;
      this.imgredcheckpoint8 = null;
      this.imgredcheckpoint9 = null;
      this.imgredcheckpoint10 = null;
      this.imgredcheckpoint11 = null;
      this.imgredcheckpoint12 = null;
      this.imgredcheckpoint13 = null;
      this.imgredcheckpoint14 = null;
      this.imgorangecheckpoint1 = null;
      this.imgorangecheckpoint2 = null;
      this.imgorangecheckpoint3 = null;
      this.imgorangecheckpoint4 = null;
      this.imgorangecheckpoint5 = null;
      this.imgorangecheckpoint6 = null;
      this.imgorangecheckpoint7 = null;
      this.imgorangecheckpoint8 = null;
      this.imgorangecheckpoint9 = null;
      this.imgorangecheckpoint10 = null;
      this.imgorangecheckpoint11 = null;
      this.imgorangecheckpoint12 = null;
      this.imgorangecheckpoint13 = null;
      this.imgorangecheckpoint14 = null;
      this.tmrCountdown = null;
      this.lbltime = null;
      this.pbtime = null;
      this.Image1 = null;
      this.Label3 = null;
      this.Label4 = null;
      this.Label5 = null;
      this.Label6 = null;
      this.Label7 = null;
      this.Label8 = null;
      this.Label9 = null;
      this.Label10 = null;
      this.Label11 = null;
      this.Label12 = null;
      this.Image3 = null;
      this.Label13 = null;
      this.Image4 = null;
    };
    this.$final = function () {
      this.Shape1 = undefined;
      this.food12 = undefined;
      this.food11 = undefined;
      this.food10 = undefined;
      this.food9 = undefined;
      this.food18 = undefined;
      this.food21 = undefined;
      this.food20 = undefined;
      this.food19 = undefined;
      this.food22 = undefined;
      this.food26 = undefined;
      this.food23 = undefined;
      this.food24 = undefined;
      this.food25 = undefined;
      this.food17 = undefined;
      this.food5 = undefined;
      this.food7 = undefined;
      this.food4 = undefined;
      this.food1 = undefined;
      this.food6 = undefined;
      this.food8 = undefined;
      this.food2 = undefined;
      this.food3 = undefined;
      this.food15 = undefined;
      this.food16 = undefined;
      this.food14 = undefined;
      this.imgbackground = undefined;
      this.food28 = undefined;
      this.imgplayer = undefined;
      this.Button1 = undefined;
      this.Button2 = undefined;
      this.Button3 = undefined;
      this.TmrFlyanimation = undefined;
      this.tmrmove = undefined;
      this.aquaghost = undefined;
      this.tmraquaanimation = undefined;
      this.lbleat = undefined;
      this.lblpoints = undefined;
      this.btnanimation = undefined;
      this.redghost = undefined;
      this.food13 = undefined;
      this.btnstart = undefined;
      this.tmrmove2 = undefined;
      this.pinkghost = undefined;
      this.tmrpinkanimation = undefined;
      this.tmrredanimation = undefined;
      this.orangeghost = undefined;
      this.tmrorangeanimation = undefined;
      this.pnllose = undefined;
      this.Label1 = undefined;
      this.Button4 = undefined;
      this.Image2 = undefined;
      this.Label2 = undefined;
      this.imgaquacheckpoint1 = undefined;
      this.imgaquacheckpoint2 = undefined;
      this.imgaquacheckpoint3 = undefined;
      this.imgaquacheckpoint4 = undefined;
      this.imgaquacheckpoint5 = undefined;
      this.imgaquacheckpoint6 = undefined;
      this.imgaquacheckpoint7 = undefined;
      this.imgaquacheckpoint8 = undefined;
      this.imgaquacheckpoint9 = undefined;
      this.imgaquacheckpoint10 = undefined;
      this.imgaquacheckpoint11 = undefined;
      this.imgaquacheckpoint12 = undefined;
      this.imgpinkcheckpoint1 = undefined;
      this.imgpinkcheckpoint2 = undefined;
      this.imgpinkcheckpoint3 = undefined;
      this.imgpinkcheckpoint4 = undefined;
      this.imgpinkcheckpoint5 = undefined;
      this.imgpinkcheckpoint6 = undefined;
      this.imgpinkcheckpoint7 = undefined;
      this.imgpinkcheckpoint8 = undefined;
      this.imgpinkcheckpoint9 = undefined;
      this.imgpinkcheckpoint10 = undefined;
      this.imgpinkcheckpoint11 = undefined;
      this.imgpinkcheckpoint12 = undefined;
      this.imgredcheckpoint1 = undefined;
      this.imgredcheckpoint2 = undefined;
      this.imgredcheckpoint3 = undefined;
      this.imgredcheckpoint4 = undefined;
      this.imgredcheckpoint5 = undefined;
      this.imgredcheckpoint6 = undefined;
      this.imgredcheckpoint7 = undefined;
      this.imgredcheckpoint8 = undefined;
      this.imgredcheckpoint9 = undefined;
      this.imgredcheckpoint10 = undefined;
      this.imgredcheckpoint11 = undefined;
      this.imgredcheckpoint12 = undefined;
      this.imgredcheckpoint13 = undefined;
      this.imgredcheckpoint14 = undefined;
      this.imgorangecheckpoint1 = undefined;
      this.imgorangecheckpoint2 = undefined;
      this.imgorangecheckpoint3 = undefined;
      this.imgorangecheckpoint4 = undefined;
      this.imgorangecheckpoint5 = undefined;
      this.imgorangecheckpoint6 = undefined;
      this.imgorangecheckpoint7 = undefined;
      this.imgorangecheckpoint8 = undefined;
      this.imgorangecheckpoint9 = undefined;
      this.imgorangecheckpoint10 = undefined;
      this.imgorangecheckpoint11 = undefined;
      this.imgorangecheckpoint12 = undefined;
      this.imgorangecheckpoint13 = undefined;
      this.imgorangecheckpoint14 = undefined;
      this.tmrCountdown = undefined;
      this.lbltime = undefined;
      this.pbtime = undefined;
      this.Image1 = undefined;
      this.Label3 = undefined;
      this.Label4 = undefined;
      this.Label5 = undefined;
      this.Label6 = undefined;
      this.Label7 = undefined;
      this.Label8 = undefined;
      this.Label9 = undefined;
      this.Label10 = undefined;
      this.Label11 = undefined;
      this.Label12 = undefined;
      this.Image3 = undefined;
      this.Label13 = undefined;
      this.Image4 = undefined;
      pas["Vcl.Forms"].TForm.$final.call(this);
    };
    this.Button1Click = function (Sender) {
      var ccolor = 0;
      var iplayerx = 0;
      var iplayery = 0;
      this.imgplayer.SetVisible(false);
      $mod.Form1.Refresh();
      iplayerx = Math.round(this.imgplayer.FLeft + ((1 / 2) * this.imgplayer.FWidth));
      iplayery = Math.round(this.imgplayer.FTop + ((1 / 2) * this.imgplayer.FHeight));
      ccolor = $mod.Form1.Canvas.GetPixel(iplayerx,iplayery);
      this.Shape1.Brush.Color = ccolor;
      this.imgplayer.SetVisible(true);
    };
    this.FormActivate = function (Sender) {
      var i = 0;
      this.btnstart.SetFocus();
      this.pbtime.SetPosition(150);
      $mod.itime = 150;
      for (i = 1; i <= 30; i++) {
        $mod.arraquacheckpointsb[i - 1] = false;
        $mod.arrpinkcheckpointsb[i - 1] = false;
        $mod.arrredcheckpointsb[i - 1] = false;
      };
      $mod.arraquacheckpoints[0].$assign(this.imgaquacheckpoint1.GetBounds());
      $mod.arraquacheckpoints[1].$assign(this.imgaquacheckpoint2.GetBounds());
      $mod.arraquacheckpoints[2].$assign(this.imgaquacheckpoint3.GetBounds());
      $mod.arraquacheckpoints[3].$assign(this.imgaquacheckpoint4.GetBounds());
      $mod.arraquacheckpoints[4].$assign(this.imgaquacheckpoint5.GetBounds());
      $mod.arraquacheckpoints[5].$assign(this.imgaquacheckpoint6.GetBounds());
      $mod.arraquacheckpoints[6].$assign(this.imgaquacheckpoint7.GetBounds());
      $mod.arraquacheckpoints[7].$assign(this.imgaquacheckpoint8.GetBounds());
      $mod.arraquacheckpoints[8].$assign(this.imgaquacheckpoint9.GetBounds());
      $mod.arraquacheckpoints[9].$assign(this.imgaquacheckpoint10.GetBounds());
      $mod.arraquacheckpoints[10].$assign(this.imgaquacheckpoint11.GetBounds());
      $mod.arraquacheckpoints[11].$assign(this.imgaquacheckpoint12.GetBounds());
      $mod.arrpinkcheckpoints[0].$assign(this.imgpinkcheckpoint1.GetBounds());
      $mod.arrpinkcheckpoints[1].$assign(this.imgpinkcheckpoint2.GetBounds());
      $mod.arrpinkcheckpoints[2].$assign(this.imgpinkcheckpoint3.GetBounds());
      $mod.arrpinkcheckpoints[3].$assign(this.imgpinkcheckpoint4.GetBounds());
      $mod.arrpinkcheckpoints[4].$assign(this.imgpinkcheckpoint5.GetBounds());
      $mod.arrpinkcheckpoints[5].$assign(this.imgpinkcheckpoint6.GetBounds());
      $mod.arrpinkcheckpoints[6].$assign(this.imgpinkcheckpoint7.GetBounds());
      $mod.arrpinkcheckpoints[7].$assign(this.imgpinkcheckpoint8.GetBounds());
      $mod.arrpinkcheckpoints[8].$assign(this.imgpinkcheckpoint9.GetBounds());
      $mod.arrpinkcheckpoints[9].$assign(this.imgpinkcheckpoint10.GetBounds());
      $mod.arrpinkcheckpoints[10].$assign(this.imgpinkcheckpoint11.GetBounds());
      $mod.arrpinkcheckpoints[11].$assign(this.imgpinkcheckpoint12.GetBounds());
      $mod.arrredcheckpoints[0].$assign(this.imgredcheckpoint1.GetBounds());
      $mod.arrredcheckpoints[1].$assign(this.imgredcheckpoint2.GetBounds());
      $mod.arrredcheckpoints[2].$assign(this.imgredcheckpoint3.GetBounds());
      $mod.arrredcheckpoints[3].$assign(this.imgredcheckpoint4.GetBounds());
      $mod.arrredcheckpoints[4].$assign(this.imgredcheckpoint5.GetBounds());
      $mod.arrredcheckpoints[5].$assign(this.imgredcheckpoint6.GetBounds());
      $mod.arrredcheckpoints[6].$assign(this.imgredcheckpoint7.GetBounds());
      $mod.arrredcheckpoints[7].$assign(this.imgredcheckpoint8.GetBounds());
      $mod.arrredcheckpoints[8].$assign(this.imgredcheckpoint9.GetBounds());
      $mod.arrredcheckpoints[9].$assign(this.imgredcheckpoint10.GetBounds());
      $mod.arrredcheckpoints[10].$assign(this.imgredcheckpoint11.GetBounds());
      $mod.arrredcheckpoints[11].$assign(this.imgredcheckpoint12.GetBounds());
      $mod.arrredcheckpoints[12].$assign(this.imgredcheckpoint13.GetBounds());
      $mod.arrredcheckpoints[13].$assign(this.imgredcheckpoint14.GetBounds());
      $mod.arrorangecheckpoints[0].$assign(this.imgorangecheckpoint1.GetBounds());
      $mod.arrorangecheckpoints[1].$assign(this.imgorangecheckpoint2.GetBounds());
      $mod.arrorangecheckpoints[2].$assign(this.imgorangecheckpoint3.GetBounds());
      $mod.arrorangecheckpoints[3].$assign(this.imgorangecheckpoint4.GetBounds());
      $mod.arrorangecheckpoints[4].$assign(this.imgorangecheckpoint5.GetBounds());
      $mod.arrorangecheckpoints[5].$assign(this.imgorangecheckpoint6.GetBounds());
      $mod.arrorangecheckpoints[6].$assign(this.imgorangecheckpoint7.GetBounds());
      $mod.arrorangecheckpoints[7].$assign(this.imgorangecheckpoint8.GetBounds());
      $mod.arrorangecheckpoints[8].$assign(this.imgorangecheckpoint9.GetBounds());
      $mod.arrorangecheckpoints[9].$assign(this.imgorangecheckpoint10.GetBounds());
      $mod.arrorangecheckpoints[10].$assign(this.imgorangecheckpoint11.GetBounds());
      $mod.arrorangecheckpoints[11].$assign(this.imgorangecheckpoint12.GetBounds());
      $mod.arrorangecheckpoints[12].$assign(this.imgorangecheckpoint13.GetBounds());
      $mod.arrorangecheckpoints[13].$assign(this.imgorangecheckpoint14.GetBounds());
      $mod.bcaneat = false;
      $mod.imgplayerrect.$assign(this.imgplayer.GetBounds());
      $mod.bbegin = false;
      for (i = 1; i <= 28; i++) {
        $mod.arrfood[i - 1] = rtl.as(this.FindComponent("food" + pas["System.SysUtils"].IntToStr(i)),pas["Vcl.ExtCtrls"].TImage);
        $mod.arrfoodrect[i - 1].$assign($mod.arrfood[i - 1].GetBounds());
        var $with = $mod.arrfoodrect[i - 1];
        $with.Top -= 1;
        $with.Left -= 1;
        $with.Right += 1;
        $with.Bottom += 1;
      };
      $mod.iframe = 0;
      $mod.sdirection = "r";
    };
    this.FormKeyPress = function (Sender, Key) {
      var playerrect = pas["Winapi.Windows"].TRect.$new();
      if ($mod.bbegin === true) {
        playerrect.$assign(this.imgplayer.GetBounds());
        playerrect.Top -= 2;
        playerrect.Left -= 2;
        playerrect.Right += 2;
        playerrect.Bottom += 2;
        if (playerrect.IntersectsWith(this.aquaghost.GetBounds())) {
          this.LoseScreen();
          return;
        } else if (playerrect.IntersectsWith(this.redghost.GetBounds())) {
          this.LoseScreen();
          return;
        } else if (playerrect.IntersectsWith(this.orangeghost.GetBounds())) {
          this.LoseScreen();
          return;
        } else if (playerrect.IntersectsWith(this.pinkghost.GetBounds())) {
          this.LoseScreen();
          return;
        };
        $mod.skey = Key.get();
        if (pas["System.SysUtils"].LowerCase($mod.skey) === "d") {
          $mod.sdirection = "r";
          if (this.Checkpath("r") === 0xF2FF) {
            this.imgplayer.SetLeft(this.imgplayer.FLeft + 1);
          };
        };
        if (pas["System.SysUtils"].LowerCase($mod.skey) === "a") {
          $mod.sdirection = "l";
          if (this.Checkpath("l") === 0xF2FF) {
            this.imgplayer.SetLeft(this.imgplayer.FLeft - 1);
          };
        };
        if (pas["System.SysUtils"].LowerCase($mod.skey) === "w") {
          $mod.sdirection = "u";
          if (this.Checkpath("u") === 0xF2FF) {
            this.imgplayer.SetTop(this.imgplayer.FTop - 1);
          };
        };
        if (pas["System.SysUtils"].LowerCase($mod.skey) === "s") {
          $mod.sdirection = "d";
          if (this.Checkpath("d") === 0xF2FF) {
            this.imgplayer.SetTop(this.imgplayer.FTop + 1);
          };
        };
        this.tmrmove.SetEnabled(true);
        this.tmrmove2.SetEnabled(true);
      };
    };
    this.FormKeyUp = function (Sender, Key, Shift) {
      this.tmrmove.SetEnabled(false);
      this.tmrmove2.SetEnabled(false);
    };
    this.TmrFlyanimationTimer = function (Sender) {
      $mod.iframe += 1;
      this.imgplayer.FPicture.LoadFromFile("Frame" + pas["System.SysUtils"].IntToStr($mod.iframe) + $mod.sdirection + ".png");
      if ($mod.iframe === 8) $mod.iframe = 0;
    };
    this.tmrmoveTimer = function (Sender) {
      var playerrect = pas["Winapi.Windows"].TRect.$new();
      if ($mod.bbegin === true) {
        playerrect.$assign(this.imgplayer.GetBounds());
        if (playerrect.IntersectsWith(this.aquaghost.GetBounds())) {
          this.LoseScreen();
          return;
        } else if (playerrect.IntersectsWith(this.redghost.GetBounds())) {
          this.LoseScreen();
          return;
        } else if (playerrect.IntersectsWith(this.orangeghost.GetBounds())) {
          this.LoseScreen();
          return;
        } else if (playerrect.IntersectsWith(this.pinkghost.GetBounds())) {
          this.LoseScreen();
          return;
        };
        if (pas["System.SysUtils"].LowerCase($mod.skey) === "d") {
          $mod.sdirection = "r";
          if (this.Checkpath("r") === 0xF2FF) {
            this.imgplayer.SetLeft(this.imgplayer.FLeft + 1);
          };
        };
        if (pas["System.SysUtils"].LowerCase($mod.skey) === "a") {
          $mod.sdirection = "l";
          if (this.Checkpath("l") === 0xF2FF) {
            this.imgplayer.SetLeft(this.imgplayer.FLeft - 1);
          };
        };
        if (pas["System.SysUtils"].LowerCase($mod.skey) === "w") {
          $mod.sdirection = "u";
          if (this.Checkpath("u") === 0xF2FF) {
            this.imgplayer.SetTop(this.imgplayer.FTop - 1);
          };
        };
        if (pas["System.SysUtils"].LowerCase($mod.skey) === "s") {
          $mod.sdirection = "d";
          if (this.Checkpath("d") === 0xF2FF) {
            this.imgplayer.SetTop(this.imgplayer.FTop + 1);
          };
        };
      };
    };
    this.Button2Click = function (Sender) {
      if (this.checkfood() === true) {
        pas["Vcl.Dialogs"].ShowMessage("true")}
       else pas["Vcl.Dialogs"].ShowMessage("False");
    };
    this.Button3Click = function (Sender) {
    };
    this.tmraquaanimationTimer = function (Sender) {
      var ileft = 0;
      var itop = 0;
      var i = 0;
      ileft = this.aquaghost.FLeft;
      itop = this.aquaghost.FTop;
      if ($mod.arraquacheckpointsb[0] === false) {
        itop += 2;
      };
      if (this.aquaghost.GetBounds().IntersectsWith($mod.arraquacheckpoints[0]) === true) {
        $mod.arraquacheckpointsb[0] = true;
        this.aquaghost.FPicture.LoadFromFile("aghostr.png");
      };
      if (($mod.arraquacheckpointsb[1] === false) && ($mod.arraquacheckpointsb[0] === true)) {
        ileft += 2;
      };
      if (this.aquaghost.GetBounds().IntersectsWith($mod.arraquacheckpoints[1]) === true) {
        $mod.arraquacheckpointsb[1] = true;
        this.aquaghost.FPicture.LoadFromFile("aghostd.png");
      };
      if (($mod.arraquacheckpointsb[2] === false) && ($mod.arraquacheckpointsb[1] === true)) {
        itop += 2;
      };
      if (this.aquaghost.GetBounds().IntersectsWith($mod.arraquacheckpoints[2]) === true) {
        $mod.arraquacheckpointsb[2] = true;
        this.aquaghost.FPicture.LoadFromFile("aghostr.png");
      };
      if (($mod.arraquacheckpointsb[3] === false) && ($mod.arraquacheckpointsb[2] === true)) {
        ileft += 2;
      };
      if (this.aquaghost.GetBounds().IntersectsWith($mod.arraquacheckpoints[3]) === true) {
        $mod.arraquacheckpointsb[3] = true;
        this.aquaghost.FPicture.LoadFromFile("aghostd.png");
      };
      if (($mod.arraquacheckpointsb[4] === false) && ($mod.arraquacheckpointsb[3] === true)) {
        itop += 2;
      };
      if (this.aquaghost.GetBounds().IntersectsWith($mod.arraquacheckpoints[4]) === true) {
        $mod.arraquacheckpointsb[4] = true;
        this.aquaghost.FPicture.LoadFromFile("aghostl.png");
      };
      if (($mod.arraquacheckpointsb[5] === false) && ($mod.arraquacheckpointsb[4] === true)) {
        ileft -= 2;
      };
      if (this.aquaghost.GetBounds().IntersectsWith($mod.arraquacheckpoints[5]) === true) {
        $mod.arraquacheckpointsb[5] = true;
        this.aquaghost.FPicture.LoadFromFile("aghostu.png");
      };
      if (($mod.arraquacheckpointsb[6] === false) && ($mod.arraquacheckpointsb[5] === true)) {
        itop -= 2;
      };
      if (this.aquaghost.GetBounds().IntersectsWith($mod.arraquacheckpoints[6]) === true) {
        $mod.arraquacheckpointsb[6] = true;
        this.aquaghost.FPicture.LoadFromFile("aghostr.png");
      };
      if (($mod.arraquacheckpointsb[7] === false) && ($mod.arraquacheckpointsb[6] === true)) {
        ileft += 2;
      };
      if (this.aquaghost.GetBounds().IntersectsWith($mod.arraquacheckpoints[7]) === true) {
        $mod.arraquacheckpointsb[7] = true;
        this.aquaghost.FPicture.LoadFromFile("aghostu.png");
      };
      if (($mod.arraquacheckpointsb[8] === false) && ($mod.arraquacheckpointsb[7] === true)) {
        itop -= 2;
      };
      if (this.aquaghost.GetBounds().IntersectsWith($mod.arraquacheckpoints[8]) === true) {
        $mod.arraquacheckpointsb[8] = true;
        this.aquaghost.FPicture.LoadFromFile("aghostl.png");
      };
      if (($mod.arraquacheckpointsb[9] === false) && ($mod.arraquacheckpointsb[8] === true)) {
        ileft -= 2;
      };
      if (this.aquaghost.GetBounds().IntersectsWith($mod.arraquacheckpoints[9]) === true) {
        $mod.arraquacheckpointsb[9] = true;
        this.aquaghost.FPicture.LoadFromFile("aghostu.png");
      };
      if (($mod.arraquacheckpointsb[10] === false) && ($mod.arraquacheckpointsb[9] === true)) {
        itop -= 2;
      };
      if (this.aquaghost.GetBounds().IntersectsWith($mod.arraquacheckpoints[10]) === true) {
        $mod.arraquacheckpointsb[10] = true;
        this.aquaghost.FPicture.LoadFromFile("aghostr.png");
      };
      if (($mod.arraquacheckpointsb[11] === false) && ($mod.arraquacheckpointsb[10] === true)) {
        ileft += 2;
      };
      if ((this.aquaghost.GetBounds().IntersectsWith($mod.arraquacheckpoints[11]) === true) && ($mod.arraquacheckpointsb[10] === true)) {
        $mod.arraquacheckpointsb[11] = true;
        this.aquaghost.FPicture.LoadFromFile("aghostd.png");
        for (i = 1; i <= 12; i++) $mod.arraquacheckpointsb[i - 1] = false;
      };
      this.aquaghost.SetLeft(ileft);
      this.aquaghost.SetTop(itop);
      if (this.aquaghost.GetBounds().IntersectsWith(this.imgplayer.GetBounds())) this.LoseScreen();
    };
    this.tmrpinkanimationTimer = function (Sender) {
      var ileft = 0;
      var itop = 0;
      var i = 0;
      ileft = this.pinkghost.FLeft;
      itop = this.pinkghost.FTop;
      if ($mod.arrpinkcheckpointsb[0] === false) {
        itop += 2;
      };
      if (this.pinkghost.GetBounds().IntersectsWith($mod.arrpinkcheckpoints[0]) === true) {
        $mod.arrpinkcheckpointsb[0] = true;
        this.pinkghost.FPicture.LoadFromFile("pghostl.png");
      };
      if (($mod.arrpinkcheckpointsb[1] === false) && ($mod.arrpinkcheckpointsb[0] === true)) {
        ileft -= 2;
      };
      if (this.pinkghost.GetBounds().IntersectsWith($mod.arrpinkcheckpoints[1]) === true) {
        $mod.arrpinkcheckpointsb[1] = true;
        this.pinkghost.FPicture.LoadFromFile("pghostd.png");
      };
      if (($mod.arrpinkcheckpointsb[2] === false) && ($mod.arrpinkcheckpointsb[1] === true)) {
        itop += 2;
      };
      if (this.pinkghost.GetBounds().IntersectsWith($mod.arrpinkcheckpoints[2]) === true) {
        $mod.arrpinkcheckpointsb[2] = true;
        this.pinkghost.FPicture.LoadFromFile("pghostl.png");
      };
      if (($mod.arrpinkcheckpointsb[3] === false) && ($mod.arrpinkcheckpointsb[2] === true)) {
        ileft -= 2;
      };
      if (this.pinkghost.GetBounds().IntersectsWith($mod.arrpinkcheckpoints[3]) === true) {
        $mod.arrpinkcheckpointsb[3] = true;
        this.pinkghost.FPicture.LoadFromFile("pghostd.png");
      };
      if (($mod.arrpinkcheckpointsb[4] === false) && ($mod.arrpinkcheckpointsb[3] === true)) {
        itop += 2;
      };
      if (this.pinkghost.GetBounds().IntersectsWith($mod.arrpinkcheckpoints[4]) === true) {
        $mod.arrpinkcheckpointsb[4] = true;
        this.pinkghost.FPicture.LoadFromFile("pghostr.png");
      };
      if (($mod.arrpinkcheckpointsb[5] === false) && ($mod.arrpinkcheckpointsb[4] === true)) {
        ileft += 2;
      };
      if (this.pinkghost.GetBounds().IntersectsWith($mod.arrpinkcheckpoints[5]) === true) {
        $mod.arrpinkcheckpointsb[5] = true;
        this.pinkghost.FPicture.LoadFromFile("pghostu.png");
      };
      if (($mod.arrpinkcheckpointsb[6] === false) && ($mod.arrpinkcheckpointsb[5] === true)) {
        itop -= 2;
      };
      if (this.pinkghost.GetBounds().IntersectsWith($mod.arrpinkcheckpoints[6]) === true) {
        $mod.arrpinkcheckpointsb[6] = true;
        this.pinkghost.FPicture.LoadFromFile("pghostl.png");
      };
      if (($mod.arrpinkcheckpointsb[7] === false) && ($mod.arrpinkcheckpointsb[6] === true)) {
        ileft -= 2;
      };
      if (this.pinkghost.GetBounds().IntersectsWith($mod.arrpinkcheckpoints[7]) === true) {
        $mod.arrpinkcheckpointsb[7] = true;
        this.pinkghost.FPicture.LoadFromFile("pghostu.png");
      };
      if (($mod.arrpinkcheckpointsb[8] === false) && ($mod.arrpinkcheckpointsb[7] === true)) {
        itop -= 2;
      };
      if (this.pinkghost.GetBounds().IntersectsWith($mod.arrpinkcheckpoints[8]) === true) {
        $mod.arrpinkcheckpointsb[8] = true;
        this.pinkghost.FPicture.LoadFromFile("pghostr.png");
      };
      if (($mod.arrpinkcheckpointsb[9] === false) && ($mod.arrpinkcheckpointsb[8] === true)) {
        ileft += 2;
      };
      if (this.pinkghost.GetBounds().IntersectsWith($mod.arrpinkcheckpoints[9]) === true) {
        $mod.arrpinkcheckpointsb[9] = true;
        this.pinkghost.FPicture.LoadFromFile("pghostu.png");
      };
      if (($mod.arrpinkcheckpointsb[10] === false) && ($mod.arrpinkcheckpointsb[9] === true)) {
        itop -= 2;
      };
      if (this.pinkghost.GetBounds().IntersectsWith($mod.arrpinkcheckpoints[10]) === true) {
        $mod.arrpinkcheckpointsb[10] = true;
        this.pinkghost.FPicture.LoadFromFile("pghostl.png");
      };
      if (($mod.arrpinkcheckpointsb[11] === false) && ($mod.arrpinkcheckpointsb[10] === true)) {
        ileft -= 2;
      };
      if ((this.pinkghost.GetBounds().IntersectsWith($mod.arrpinkcheckpoints[11]) === true) && ($mod.arrpinkcheckpointsb[10] === true)) {
        $mod.arrpinkcheckpointsb[11] = true;
        this.pinkghost.FPicture.LoadFromFile("pghostd.png");
        for (i = 1; i <= 12; i++) $mod.arrpinkcheckpointsb[i - 1] = false;
      };
      this.pinkghost.SetLeft(ileft);
      this.pinkghost.SetTop(itop);
      if (this.pinkghost.GetBounds().IntersectsWith(this.imgplayer.GetBounds())) this.LoseScreen();
    };
    this.tmrredanimationTimer = function (Sender) {
      var ileft = 0;
      var itop = 0;
      var i = 0;
      ileft = this.redghost.FLeft;
      itop = this.redghost.FTop;
      if ($mod.arrredcheckpointsb[0] === false) {
        itop -= 2;
      };
      if (this.redghost.GetBounds().IntersectsWith($mod.arrredcheckpoints[0]) === true) {
        $mod.arrredcheckpointsb[0] = true;
        this.redghost.FPicture.LoadFromFile("rghostr.png");
      };
      if (($mod.arrredcheckpointsb[1] === false) && ($mod.arrredcheckpointsb[0] === true)) {
        ileft += 2;
      };
      if (this.redghost.GetBounds().IntersectsWith($mod.arrredcheckpoints[1]) === true) {
        $mod.arrredcheckpointsb[1] = true;
        this.redghost.FPicture.LoadFromFile("rghostd.png");
      };
      if (($mod.arrredcheckpointsb[2] === false) && ($mod.arrredcheckpointsb[1] === true)) {
        itop += 2;
      };
      if (this.redghost.GetBounds().IntersectsWith($mod.arrredcheckpoints[2]) === true) {
        $mod.arrredcheckpointsb[2] = true;
        this.redghost.FPicture.LoadFromFile("rghostl.png");
      };
      if (($mod.arrredcheckpointsb[3] === false) && ($mod.arrredcheckpointsb[2] === true)) {
        ileft -= 2;
      };
      if (this.redghost.GetBounds().IntersectsWith($mod.arrredcheckpoints[3]) === true) {
        $mod.arrredcheckpointsb[3] = true;
        this.redghost.FPicture.LoadFromFile("rghostd.png");
      };
      if (($mod.arrredcheckpointsb[4] === false) && ($mod.arrredcheckpointsb[3] === true)) {
        itop += 2;
      };
      if (this.redghost.GetBounds().IntersectsWith($mod.arrredcheckpoints[4]) === true) {
        $mod.arrredcheckpointsb[4] = true;
        this.redghost.FPicture.LoadFromFile("rghostl.png");
      };
      if (($mod.arrredcheckpointsb[5] === false) && ($mod.arrredcheckpointsb[4] === true)) {
        ileft -= 2;
      };
      if (this.redghost.GetBounds().IntersectsWith($mod.arrredcheckpoints[5]) === true) {
        $mod.arrredcheckpointsb[5] = true;
        this.redghost.FPicture.LoadFromFile("rghostd.png");
      };
      if (($mod.arrredcheckpointsb[6] === false) && ($mod.arrredcheckpointsb[5] === true)) {
        itop += 2;
      };
      if (this.redghost.GetBounds().IntersectsWith($mod.arrredcheckpoints[6]) === true) {
        $mod.arrredcheckpointsb[6] = true;
        this.redghost.FPicture.LoadFromFile("rghostl.png");
      };
      if (($mod.arrredcheckpointsb[7] === false) && ($mod.arrredcheckpointsb[6] === true)) {
        ileft -= 2;
      };
      if (this.redghost.GetBounds().IntersectsWith($mod.arrredcheckpoints[7]) === true) {
        $mod.arrredcheckpointsb[7] = true;
        this.redghost.FPicture.LoadFromFile("rghostu.png");
      };
      if (($mod.arrredcheckpointsb[8] === false) && ($mod.arrredcheckpointsb[7] === true)) {
        itop -= 2;
      };
      if (this.redghost.GetBounds().IntersectsWith($mod.arrredcheckpoints[8]) === true) {
        $mod.arrredcheckpointsb[8] = true;
        this.redghost.FPicture.LoadFromFile("rghostr.png");
      };
      if (($mod.arrredcheckpointsb[9] === false) && ($mod.arrredcheckpointsb[8] === true)) {
        ileft += 2;
      };
      if (this.redghost.GetBounds().IntersectsWith($mod.arrredcheckpoints[9]) === true) {
        $mod.arrredcheckpointsb[9] = true;
        this.redghost.FPicture.LoadFromFile("rghostu.png");
      };
      if (($mod.arrredcheckpointsb[10] === false) && ($mod.arrredcheckpointsb[9] === true)) {
        itop -= 2;
      };
      if (this.redghost.GetBounds().IntersectsWith($mod.arrredcheckpoints[10]) === true) {
        $mod.arrredcheckpointsb[10] = true;
        this.redghost.FPicture.LoadFromFile("rghostr.png");
      };
      if (($mod.arrredcheckpointsb[11] === false) && ($mod.arrredcheckpointsb[10] === true)) {
        ileft += 2;
      };
      if ((this.redghost.GetBounds().IntersectsWith($mod.arrredcheckpoints[11]) === true) && ($mod.arrredcheckpointsb[10] === true)) {
        $mod.arrredcheckpointsb[11] = true;
        this.redghost.FPicture.LoadFromFile("rghostu.png");
      };
      if (($mod.arrredcheckpointsb[12] === false) && ($mod.arrredcheckpointsb[11] === true)) {
        itop -= 2;
      };
      if ((this.redghost.GetBounds().IntersectsWith($mod.arrredcheckpoints[12]) === true) && ($mod.arrredcheckpointsb[10] === true)) {
        $mod.arrredcheckpointsb[12] = true;
        this.redghost.FPicture.LoadFromFile("rghostr.png");
      };
      if (($mod.arrredcheckpointsb[13] === false) && ($mod.arrredcheckpointsb[12] === true)) {
        ileft += 2;
      };
      if ((this.redghost.GetBounds().IntersectsWith($mod.arrredcheckpoints[13]) === true) && ($mod.arrredcheckpointsb[10] === true)) {
        $mod.arrredcheckpointsb[13] = true;
        this.redghost.FPicture.LoadFromFile("rghostu.png");
        for (i = 1; i <= 14; i++) $mod.arrredcheckpointsb[i - 1] = false;
      };
      this.redghost.SetLeft(ileft);
      this.redghost.SetTop(itop);
      if (this.redghost.GetBounds().IntersectsWith(this.imgplayer.GetBounds())) this.LoseScreen();
    };
    this.tmrorangeanimationTimer = function (Sender) {
      var ileft = 0;
      var itop = 0;
      var i = 0;
      ileft = this.orangeghost.FLeft;
      itop = this.orangeghost.FTop;
      if ($mod.arrorangecheckpointsb[0] === false) {
        itop -= 2;
      };
      if (this.orangeghost.GetBounds().IntersectsWith($mod.arrorangecheckpoints[0]) === true) {
        $mod.arrorangecheckpointsb[0] = true;
        this.orangeghost.FPicture.LoadFromFile("oghostl.png");
      };
      if (($mod.arrorangecheckpointsb[1] === false) && ($mod.arrorangecheckpointsb[0] === true)) {
        ileft -= 2;
      };
      if (this.orangeghost.GetBounds().IntersectsWith($mod.arrorangecheckpoints[1]) === true) {
        $mod.arrorangecheckpointsb[1] = true;
        this.orangeghost.FPicture.LoadFromFile("oghostd.png");
      };
      if (($mod.arrorangecheckpointsb[2] === false) && ($mod.arrorangecheckpointsb[1] === true)) {
        itop += 2;
      };
      if (this.orangeghost.GetBounds().IntersectsWith($mod.arrorangecheckpoints[2]) === true) {
        $mod.arrorangecheckpointsb[2] = true;
        this.orangeghost.FPicture.LoadFromFile("oghostr.png");
      };
      if (($mod.arrorangecheckpointsb[3] === false) && ($mod.arrorangecheckpointsb[2] === true)) {
        ileft += 2;
      };
      if (this.orangeghost.GetBounds().IntersectsWith($mod.arrorangecheckpoints[3]) === true) {
        $mod.arrorangecheckpointsb[3] = true;
        this.orangeghost.FPicture.LoadFromFile("oghostd.png");
      };
      if (($mod.arrorangecheckpointsb[4] === false) && ($mod.arrorangecheckpointsb[3] === true)) {
        itop += 2;
      };
      if (this.orangeghost.GetBounds().IntersectsWith($mod.arrorangecheckpoints[4]) === true) {
        $mod.arrorangecheckpointsb[4] = true;
        this.orangeghost.FPicture.LoadFromFile("oghostr.png");
      };
      if (($mod.arrorangecheckpointsb[5] === false) && ($mod.arrorangecheckpointsb[4] === true)) {
        ileft += 2;
      };
      if (this.orangeghost.GetBounds().IntersectsWith($mod.arrorangecheckpoints[5]) === true) {
        $mod.arrorangecheckpointsb[5] = true;
        this.orangeghost.FPicture.LoadFromFile("oghostd.png");
      };
      if (($mod.arrorangecheckpointsb[6] === false) && ($mod.arrorangecheckpointsb[5] === true)) {
        itop += 2;
      };
      if (this.orangeghost.GetBounds().IntersectsWith($mod.arrorangecheckpoints[6]) === true) {
        $mod.arrorangecheckpointsb[6] = true;
        this.orangeghost.FPicture.LoadFromFile("oghostr.png");
      };
      if (($mod.arrorangecheckpointsb[7] === false) && ($mod.arrorangecheckpointsb[6] === true)) {
        ileft += 2;
      };
      if (this.orangeghost.GetBounds().IntersectsWith($mod.arrorangecheckpoints[7]) === true) {
        $mod.arrorangecheckpointsb[7] = true;
        this.orangeghost.FPicture.LoadFromFile("oghostu.png");
      };
      if (($mod.arrorangecheckpointsb[8] === false) && ($mod.arrorangecheckpointsb[7] === true)) {
        itop -= 2;
      };
      if (this.orangeghost.GetBounds().IntersectsWith($mod.arrorangecheckpoints[8]) === true) {
        $mod.arrorangecheckpointsb[8] = true;
        this.orangeghost.FPicture.LoadFromFile("oghostl.png");
      };
      if (($mod.arrorangecheckpointsb[9] === false) && ($mod.arrorangecheckpointsb[8] === true)) {
        ileft -= 2;
      };
      if (this.orangeghost.GetBounds().IntersectsWith($mod.arrorangecheckpoints[9]) === true) {
        $mod.arrorangecheckpointsb[9] = true;
        this.orangeghost.FPicture.LoadFromFile("oghostu.png");
      };
      if (($mod.arrorangecheckpointsb[10] === false) && ($mod.arrorangecheckpointsb[9] === true)) {
        itop -= 2;
      };
      if (this.orangeghost.GetBounds().IntersectsWith($mod.arrorangecheckpoints[10]) === true) {
        $mod.arrorangecheckpointsb[10] = true;
        this.orangeghost.FPicture.LoadFromFile("oghostl.png");
      };
      if (($mod.arrorangecheckpointsb[11] === false) && ($mod.arrorangecheckpointsb[10] === true)) {
        ileft -= 2;
      };
      if ((this.orangeghost.GetBounds().IntersectsWith($mod.arrorangecheckpoints[11]) === true) && ($mod.arrorangecheckpointsb[10] === true)) {
        $mod.arrorangecheckpointsb[11] = true;
      };
      if (($mod.arrorangecheckpointsb[12] === false) && ($mod.arrorangecheckpointsb[11] === true)) {
        itop -= 2;
      };
      if ((this.orangeghost.GetBounds().IntersectsWith($mod.arrorangecheckpoints[12]) === true) && ($mod.arrorangecheckpointsb[10] === true)) {
        $mod.arrorangecheckpointsb[12] = true;
        this.orangeghost.FPicture.LoadFromFile("oghostl.png");
      };
      if (($mod.arrorangecheckpointsb[13] === false) && ($mod.arrorangecheckpointsb[12] === true)) {
        ileft -= 2;
      };
      if ((this.orangeghost.GetBounds().IntersectsWith($mod.arrorangecheckpoints[13]) === true) && ($mod.arrorangecheckpointsb[10] === true)) {
        $mod.arrorangecheckpointsb[13] = true;
        this.orangeghost.FPicture.LoadFromFile("oghostu.png");
        for (i = 1; i <= 14; i++) $mod.arrorangecheckpointsb[i - 1] = false;
      };
      this.orangeghost.SetLeft(ileft);
      this.orangeghost.SetTop(itop);
      if (this.orangeghost.GetBounds().IntersectsWith(this.imgplayer.GetBounds())) this.LoseScreen();
    };
    this.btnstartClick = function (Sender) {
      this.tmrCountdown.SetEnabled(true);
      this.tmraquaanimation.SetEnabled(true);
      this.tmrpinkanimation.SetEnabled(true);
      this.tmrredanimation.SetEnabled(true);
      this.tmrorangeanimation.SetEnabled(true);
      this.TmrFlyanimation.SetEnabled(true);
      $mod.Form1.KeyPreview = true;
      this.btnstart.SetEnabled(false);
      $mod.bbegin = true;
    };
    this.LoseScreen = function () {
      var i = 0;
      for (i = 1; i <= 20; i++) {
        $mod.arraquacheckpointsb[i - 1] = false;
        $mod.arrredcheckpointsb[i - 1] = false;
        $mod.arrorangecheckpointsb[i - 1] = false;
        $mod.arrpinkcheckpointsb[i - 1] = false;
      };
      this.tmraquaanimation.SetEnabled(false);
      this.tmrredanimation.SetEnabled(false);
      this.tmrorangeanimation.SetEnabled(false);
      this.tmrpinkanimation.SetEnabled(false);
      this.tmrCountdown.SetEnabled(false);
      this.tmrmove.SetEnabled(false);
      this.tmrmove2.SetEnabled(false);
      this.aquaghost.SetLeft(145);
      this.aquaghost.SetTop(460);
      this.pinkghost.SetLeft(500);
      this.pinkghost.SetTop(460);
      this.orangeghost.SetLeft(145);
      this.orangeghost.SetTop(106);
      this.redghost.SetLeft(500);
      this.redghost.SetTop(106);
      this.redghost.FPicture.LoadFromFile("rghostu.png");
      this.pinkghost.FPicture.LoadFromFile("pghostd.png");
      this.aquaghost.FPicture.LoadFromFile("aghostd.png");
      this.orangeghost.FPicture.LoadFromFile("oghostu.png");
      $mod.Form1.KeyPreview = false;
      this.pnllose.SetLeft(244);
      this.pnllose.SetTop(255);
      $mod.bbegin = false;
    };
    this.Button4Click = function (Sender) {
      pas["Vcl.Forms"].Application.Terminate();
    };
    this.tmrCountdownTimer = function (Sender) {
      $mod.itime -= 1;
      if ($mod.itime === 0) this.LoseScreen();
      this.lbltime.SetHeight(60);
      this.lbltime.SetCaption("Time:" + pas["System.SysUtils"].IntToStr($mod.itime) + " (Seconds)");
      this.pbtime.SetPosition($mod.itime);
      if ($mod.itime === 80) this.pbtime.SetState(pas["Vcl.ComCtrls"].TProgressBarState.pbsPaused);
      if ($mod.itime === 20) this.pbtime.SetState(pas["Vcl.ComCtrls"].TProgressBarState.pbsError);
    };
    this.Checkpath = function (sdirection) {
      var Result = 0;
      var ccolor = 0;
      var i = 0;
      var arrplayerx = rtl.arraySetLength(null,0,27);
      var arrplayery = rtl.arraySetLength(null,0,27);
      var igreen = 0;
      $mod.bcaneat = true;
      var $tmp = sdirection.charAt(0);
      if ($tmp === "u") {
        for (i = 1; i <= 20; i++) {
          arrplayerx[i - 1] = Math.round(this.imgplayer.FLeft + 1 + i);
          arrplayery[i - 1] = Math.round(this.imgplayer.FTop - 1);
        };
      } else if ($tmp === "d") {
        for (i = 1; i <= 20; i++) {
          arrplayerx[i - 1] = Math.round(this.imgplayer.FLeft + 1 + i);
          arrplayery[i - 1] = Math.round(this.imgplayer.FTop + this.imgplayer.FHeight);
        };
      } else if ($tmp === "l") {
        for (i = 1; i <= 20; i++) {
          arrplayerx[i - 1] = Math.round(this.imgplayer.FLeft - 1);
          arrplayery[i - 1] = Math.round(this.imgplayer.FTop + 1 + i);
        };
      } else if ($tmp === "r") {
        for (i = 1; i <= 20; i++) {
          arrplayerx[i - 1] = Math.round(this.imgplayer.FLeft + this.imgplayer.FWidth);
          arrplayery[i - 1] = Math.round(this.imgplayer.FTop + 1 + i);
        };
      };
      for (i = 1; i <= 20; i++) {
        ccolor = $mod.Form1.Canvas.GetPixel(arrplayerx[i - 1],arrplayery[i - 1]);
        igreen = pas["Winapi.Windows"].GetGValue(ccolor);
        if (igreen < 150) {
          if (!((igreen === 101) || (igreen === 74) || (igreen === 105) || (igreen === 76) || (igreen === 27) || (igreen === 24) || (igreen === 25) || (igreen === 26) || (igreen === 39))) break;
          if (igreen === 24) break;
        };
      };
      if (($mod.bcaneat === true) && (this.checkfood() === true)) {
        $mod.arrfoodrect[$mod.ieat - 1].Left = 800;
        $mod.arrfood[$mod.ieat - 1].SetPicture(null);
        $mod.ipoints += 50;
        this.lblpoints.SetCaption("Points: " + pas["System.SysUtils"].IntToStr($mod.ipoints));
        if ($mod.ipoints === 1400) {
          this.pnllose.SetColor(65280);
          this.Label1.SetCaption("You win");
          this.LoseScreen();
        };
      } else this.lbleat.SetCaption("can not eat");
      Result = ccolor;
      return Result;
    };
    this.checkfood = function () {
      var Result = false;
      var i = 0;
      $mod.imgplayerrect.$assign(this.imgplayer.GetBounds());
      var $tmp = $mod.sdirection.charAt(0);
      if ($tmp === "d") {
        $mod.imgplayerrect.Top = $mod.imgplayerrect.Top + 1;
        $mod.imgplayerrect.SetH($mod.imgplayerrect.GetH() + 1);
      } else if ($tmp === "l") {
        $mod.imgplayerrect.Left = $mod.imgplayerrect.Left - 1;
        $mod.imgplayerrect.SetW($mod.imgplayerrect.GetW() - 1);
      } else if ($tmp === "r") {
        $mod.imgplayerrect.Left = $mod.imgplayerrect.Left + 1;
        $mod.imgplayerrect.SetW($mod.imgplayerrect.GetW() + 1);
      } else if ($tmp === "w") {
        $mod.imgplayerrect.Top = $mod.imgplayerrect.Top - 1;
        $mod.imgplayerrect.SetH($mod.imgplayerrect.GetH() - 1);
      };
      for (i = 1; i <= 28; i++) {
        if ($mod.arrfoodrect[i - 1].IntersectsWith($mod.imgplayerrect) === true) {
          Result = true;
          $mod.ieat = i;
          return Result;
        };
      };
      Result = false;
      return Result;
    };
    var $r = this.$rtti;
    $r.addField("Shape1",pas["Vcl.ExtCtrls"].$rtti["TShape"],4);
    $r.addField("food12",pas["Vcl.ExtCtrls"].$rtti["TImage"],4);
    $r.addField("food11",pas["Vcl.ExtCtrls"].$rtti["TImage"],4);
    $r.addField("food10",pas["Vcl.ExtCtrls"].$rtti["TImage"],4);
    $r.addField("food9",pas["Vcl.ExtCtrls"].$rtti["TImage"],4);
    $r.addField("food18",pas["Vcl.ExtCtrls"].$rtti["TImage"],4);
    $r.addField("food21",pas["Vcl.ExtCtrls"].$rtti["TImage"],4);
    $r.addField("food20",pas["Vcl.ExtCtrls"].$rtti["TImage"],4);
    $r.addField("food19",pas["Vcl.ExtCtrls"].$rtti["TImage"],4);
    $r.addField("food22",pas["Vcl.ExtCtrls"].$rtti["TImage"],4);
    $r.addField("food26",pas["Vcl.ExtCtrls"].$rtti["TImage"],4);
    $r.addField("food23",pas["Vcl.ExtCtrls"].$rtti["TImage"],4);
    $r.addField("food24",pas["Vcl.ExtCtrls"].$rtti["TImage"],4);
    $r.addField("food25",pas["Vcl.ExtCtrls"].$rtti["TImage"],4);
    $r.addField("food17",pas["Vcl.ExtCtrls"].$rtti["TImage"],4);
    $r.addField("food5",pas["Vcl.ExtCtrls"].$rtti["TImage"],4);
    $r.addField("food7",pas["Vcl.ExtCtrls"].$rtti["TImage"],4);
    $r.addField("food4",pas["Vcl.ExtCtrls"].$rtti["TImage"],4);
    $r.addField("food1",pas["Vcl.ExtCtrls"].$rtti["TImage"],4);
    $r.addField("food6",pas["Vcl.ExtCtrls"].$rtti["TImage"],4);
    $r.addField("food8",pas["Vcl.ExtCtrls"].$rtti["TImage"],4);
    $r.addField("food2",pas["Vcl.ExtCtrls"].$rtti["TImage"],4);
    $r.addField("food3",pas["Vcl.ExtCtrls"].$rtti["TImage"],4);
    $r.addField("food15",pas["Vcl.ExtCtrls"].$rtti["TImage"],4);
    $r.addField("food16",pas["Vcl.ExtCtrls"].$rtti["TImage"],4);
    $r.addField("food14",pas["Vcl.ExtCtrls"].$rtti["TImage"],4);
    $r.addField("imgbackground",pas["Vcl.ExtCtrls"].$rtti["TImage"],4);
    $r.addField("food28",pas["Vcl.ExtCtrls"].$rtti["TImage"],4);
    $r.addField("imgplayer",pas["Vcl.ExtCtrls"].$rtti["TImage"],4);
    $r.addField("Button1",pas["Vcl.StdCtrls"].$rtti["TButton"],4);
    $r.addField("Button2",pas["Vcl.StdCtrls"].$rtti["TButton"],4);
    $r.addField("Button3",pas["Vcl.StdCtrls"].$rtti["TButton"],4);
    $r.addField("TmrFlyanimation",pas["Vcl.ExtCtrls"].$rtti["TTimer"],4);
    $r.addField("tmrmove",pas["Vcl.ExtCtrls"].$rtti["TTimer"],4);
    $r.addField("aquaghost",pas["Vcl.ExtCtrls"].$rtti["TImage"],4);
    $r.addField("tmraquaanimation",pas["Vcl.ExtCtrls"].$rtti["TTimer"],4);
    $r.addField("lbleat",pas["Vcl.StdCtrls"].$rtti["TLabel"],4);
    $r.addField("lblpoints",pas["Vcl.StdCtrls"].$rtti["TLabel"],4);
    $r.addField("btnanimation",pas["Vcl.StdCtrls"].$rtti["TButton"],4);
    $r.addField("redghost",pas["Vcl.ExtCtrls"].$rtti["TImage"],4);
    $r.addField("food13",pas["Vcl.ExtCtrls"].$rtti["TImage"],4);
    $r.addField("btnstart",pas["Vcl.StdCtrls"].$rtti["TButton"],4);
    $r.addField("tmrmove2",pas["Vcl.ExtCtrls"].$rtti["TTimer"],4);
    $r.addField("pinkghost",pas["Vcl.ExtCtrls"].$rtti["TImage"],4);
    $r.addField("tmrpinkanimation",pas["Vcl.ExtCtrls"].$rtti["TTimer"],4);
    $r.addField("tmrredanimation",pas["Vcl.ExtCtrls"].$rtti["TTimer"],4);
    $r.addField("orangeghost",pas["Vcl.ExtCtrls"].$rtti["TImage"],4);
    $r.addField("tmrorangeanimation",pas["Vcl.ExtCtrls"].$rtti["TTimer"],4);
    $r.addField("pnllose",pas["Vcl.ExtCtrls"].$rtti["TPanel"],4);
    $r.addField("Label1",pas["Vcl.StdCtrls"].$rtti["TLabel"],4);
    $r.addField("Button4",pas["Vcl.StdCtrls"].$rtti["TButton"],4);
    $r.addField("Image2",pas["Vcl.ExtCtrls"].$rtti["TImage"],4);
    $r.addField("Label2",pas["Vcl.StdCtrls"].$rtti["TLabel"],4);
    $r.addField("imgaquacheckpoint1",pas["Vcl.ExtCtrls"].$rtti["TImage"],4);
    $r.addField("imgaquacheckpoint2",pas["Vcl.ExtCtrls"].$rtti["TImage"],4);
    $r.addField("imgaquacheckpoint3",pas["Vcl.ExtCtrls"].$rtti["TImage"],4);
    $r.addField("imgaquacheckpoint4",pas["Vcl.ExtCtrls"].$rtti["TImage"],4);
    $r.addField("imgaquacheckpoint5",pas["Vcl.ExtCtrls"].$rtti["TImage"],4);
    $r.addField("imgaquacheckpoint6",pas["Vcl.ExtCtrls"].$rtti["TImage"],4);
    $r.addField("imgaquacheckpoint7",pas["Vcl.ExtCtrls"].$rtti["TImage"],4);
    $r.addField("imgaquacheckpoint8",pas["Vcl.ExtCtrls"].$rtti["TImage"],4);
    $r.addField("imgaquacheckpoint9",pas["Vcl.ExtCtrls"].$rtti["TImage"],4);
    $r.addField("imgaquacheckpoint10",pas["Vcl.ExtCtrls"].$rtti["TImage"],4);
    $r.addField("imgaquacheckpoint11",pas["Vcl.ExtCtrls"].$rtti["TImage"],4);
    $r.addField("imgaquacheckpoint12",pas["Vcl.ExtCtrls"].$rtti["TImage"],4);
    $r.addField("imgpinkcheckpoint1",pas["Vcl.ExtCtrls"].$rtti["TImage"],4);
    $r.addField("imgpinkcheckpoint2",pas["Vcl.ExtCtrls"].$rtti["TImage"],4);
    $r.addField("imgpinkcheckpoint3",pas["Vcl.ExtCtrls"].$rtti["TImage"],4);
    $r.addField("imgpinkcheckpoint4",pas["Vcl.ExtCtrls"].$rtti["TImage"],4);
    $r.addField("imgpinkcheckpoint5",pas["Vcl.ExtCtrls"].$rtti["TImage"],4);
    $r.addField("imgpinkcheckpoint6",pas["Vcl.ExtCtrls"].$rtti["TImage"],4);
    $r.addField("imgpinkcheckpoint7",pas["Vcl.ExtCtrls"].$rtti["TImage"],4);
    $r.addField("imgpinkcheckpoint8",pas["Vcl.ExtCtrls"].$rtti["TImage"],4);
    $r.addField("imgpinkcheckpoint9",pas["Vcl.ExtCtrls"].$rtti["TImage"],4);
    $r.addField("imgpinkcheckpoint10",pas["Vcl.ExtCtrls"].$rtti["TImage"],4);
    $r.addField("imgpinkcheckpoint11",pas["Vcl.ExtCtrls"].$rtti["TImage"],4);
    $r.addField("imgpinkcheckpoint12",pas["Vcl.ExtCtrls"].$rtti["TImage"],4);
    $r.addField("imgredcheckpoint1",pas["Vcl.ExtCtrls"].$rtti["TImage"],4);
    $r.addField("imgredcheckpoint2",pas["Vcl.ExtCtrls"].$rtti["TImage"],4);
    $r.addField("imgredcheckpoint3",pas["Vcl.ExtCtrls"].$rtti["TImage"],4);
    $r.addField("imgredcheckpoint4",pas["Vcl.ExtCtrls"].$rtti["TImage"],4);
    $r.addField("imgredcheckpoint5",pas["Vcl.ExtCtrls"].$rtti["TImage"],4);
    $r.addField("imgredcheckpoint6",pas["Vcl.ExtCtrls"].$rtti["TImage"],4);
    $r.addField("imgredcheckpoint7",pas["Vcl.ExtCtrls"].$rtti["TImage"],4);
    $r.addField("imgredcheckpoint8",pas["Vcl.ExtCtrls"].$rtti["TImage"],4);
    $r.addField("imgredcheckpoint9",pas["Vcl.ExtCtrls"].$rtti["TImage"],4);
    $r.addField("imgredcheckpoint10",pas["Vcl.ExtCtrls"].$rtti["TImage"],4);
    $r.addField("imgredcheckpoint11",pas["Vcl.ExtCtrls"].$rtti["TImage"],4);
    $r.addField("imgredcheckpoint12",pas["Vcl.ExtCtrls"].$rtti["TImage"],4);
    $r.addField("imgredcheckpoint13",pas["Vcl.ExtCtrls"].$rtti["TImage"],4);
    $r.addField("imgredcheckpoint14",pas["Vcl.ExtCtrls"].$rtti["TImage"],4);
    $r.addField("imgorangecheckpoint1",pas["Vcl.ExtCtrls"].$rtti["TImage"],4);
    $r.addField("imgorangecheckpoint2",pas["Vcl.ExtCtrls"].$rtti["TImage"],4);
    $r.addField("imgorangecheckpoint3",pas["Vcl.ExtCtrls"].$rtti["TImage"],4);
    $r.addField("imgorangecheckpoint4",pas["Vcl.ExtCtrls"].$rtti["TImage"],4);
    $r.addField("imgorangecheckpoint5",pas["Vcl.ExtCtrls"].$rtti["TImage"],4);
    $r.addField("imgorangecheckpoint6",pas["Vcl.ExtCtrls"].$rtti["TImage"],4);
    $r.addField("imgorangecheckpoint7",pas["Vcl.ExtCtrls"].$rtti["TImage"],4);
    $r.addField("imgorangecheckpoint8",pas["Vcl.ExtCtrls"].$rtti["TImage"],4);
    $r.addField("imgorangecheckpoint9",pas["Vcl.ExtCtrls"].$rtti["TImage"],4);
    $r.addField("imgorangecheckpoint10",pas["Vcl.ExtCtrls"].$rtti["TImage"],4);
    $r.addField("imgorangecheckpoint11",pas["Vcl.ExtCtrls"].$rtti["TImage"],4);
    $r.addField("imgorangecheckpoint12",pas["Vcl.ExtCtrls"].$rtti["TImage"],4);
    $r.addField("imgorangecheckpoint13",pas["Vcl.ExtCtrls"].$rtti["TImage"],4);
    $r.addField("imgorangecheckpoint14",pas["Vcl.ExtCtrls"].$rtti["TImage"],4);
    $r.addField("tmrCountdown",pas["Vcl.ExtCtrls"].$rtti["TTimer"],4);
    $r.addField("lbltime",pas["Vcl.StdCtrls"].$rtti["TLabel"],4);
    $r.addField("pbtime",pas["Vcl.ComCtrls"].$rtti["TProgressBar"],4);
    $r.addField("Image1",pas["Vcl.ExtCtrls"].$rtti["TImage"],4);
    $r.addField("Label3",pas["Vcl.StdCtrls"].$rtti["TLabel"],4);
    $r.addField("Label4",pas["Vcl.StdCtrls"].$rtti["TLabel"],4);
    $r.addField("Label5",pas["Vcl.StdCtrls"].$rtti["TLabel"],4);
    $r.addField("Label6",pas["Vcl.StdCtrls"].$rtti["TLabel"],4);
    $r.addField("Label7",pas["Vcl.StdCtrls"].$rtti["TLabel"],4);
    $r.addField("Label8",pas["Vcl.StdCtrls"].$rtti["TLabel"],4);
    $r.addField("Label9",pas["Vcl.StdCtrls"].$rtti["TLabel"],4);
    $r.addField("Label10",pas["Vcl.StdCtrls"].$rtti["TLabel"],4);
    $r.addField("Label11",pas["Vcl.StdCtrls"].$rtti["TLabel"],4);
    $r.addField("Label12",pas["Vcl.StdCtrls"].$rtti["TLabel"],4);
    $r.addField("Image3",pas["Vcl.ExtCtrls"].$rtti["TImage"],4);
    $r.addField("Label13",pas["Vcl.StdCtrls"].$rtti["TLabel"],4);
    $r.addField("Image4",pas["Vcl.ExtCtrls"].$rtti["TImage"],4);
    $r.addMethod("Button1Click",0,[["Sender",pas.System.$rtti["TObject"]]],4);
    $r.addMethod("FormActivate",0,[["Sender",pas.System.$rtti["TObject"]]],4);
    $r.addMethod("FormKeyPress",0,[["Sender",pas.System.$rtti["TObject"]],["Key",rtl.char,1]],4);
    $r.addMethod("FormKeyUp",0,[["Sender",pas.System.$rtti["TObject"]],["Key",rtl.word,1],["Shift",pas["System.Classes"].$rtti["TShiftState"]]],4);
    $r.addMethod("TmrFlyanimationTimer",0,[["Sender",pas.System.$rtti["TObject"]]],4);
    $r.addMethod("tmrmoveTimer",0,[["Sender",pas.System.$rtti["TObject"]]],4);
    $r.addMethod("Button2Click",0,[["Sender",pas.System.$rtti["TObject"]]],4);
    $r.addMethod("Button3Click",0,[["Sender",pas.System.$rtti["TObject"]]],4);
    $r.addMethod("tmraquaanimationTimer",0,[["Sender",pas.System.$rtti["TObject"]]],4);
    $r.addMethod("tmrpinkanimationTimer",0,[["Sender",pas.System.$rtti["TObject"]]],4);
    $r.addMethod("tmrredanimationTimer",0,[["Sender",pas.System.$rtti["TObject"]]],4);
    $r.addMethod("tmrorangeanimationTimer",0,[["Sender",pas.System.$rtti["TObject"]]],4);
    $r.addMethod("btnstartClick",0,[["Sender",pas.System.$rtti["TObject"]]],4);
    $r.addMethod("LoseScreen",0,[],4);
    $r.addMethod("Button4Click",0,[["Sender",pas.System.$rtti["TObject"]]],4);
    $r.addMethod("tmrCountdownTimer",0,[["Sender",pas.System.$rtti["TObject"]]],4);
  });
  this.Form1 = null;
  this.iframe = 0;
  this.sdirection = "";
  this.ieat = 0;
  this.itime = 0;
  this.skey = "";
  this.arrfood = rtl.arraySetLength(null,null,29);
  this.arrfoodrect$a$clone = function (a) {
    var b = [];
    b.length = 29;
    for (var c = 0; c < 29; c++) b[c] = pas["Winapi.Windows"].TRect.$clone(a[c]);
    return b;
  };
  this.arrfoodrect = rtl.arraySetLength(null,pas["Winapi.Windows"].TRect,29);
  this.imgplayerrect = pas["Winapi.Windows"].TRect.$new();
  this.bcaneat = false;
  this.ipoints = 0;
  this.bbegin = false;
  this.arraquacheckpointsb = rtl.arraySetLength(null,false,30);
  this.arraquacheckpoints$a$clone = function (a) {
    var b = [];
    b.length = 30;
    for (var c = 0; c < 30; c++) b[c] = pas["Winapi.Windows"].TRect.$clone(a[c]);
    return b;
  };
  this.arraquacheckpoints = rtl.arraySetLength(null,pas["Winapi.Windows"].TRect,30);
  this.arrpinkcheckpointsb = rtl.arraySetLength(null,false,30);
  this.arrpinkcheckpoints$a$clone = function (a) {
    var b = [];
    b.length = 30;
    for (var c = 0; c < 30; c++) b[c] = pas["Winapi.Windows"].TRect.$clone(a[c]);
    return b;
  };
  this.arrpinkcheckpoints = rtl.arraySetLength(null,pas["Winapi.Windows"].TRect,30);
  this.arrredcheckpointsb = rtl.arraySetLength(null,false,30);
  this.arrredcheckpoints$a$clone = function (a) {
    var b = [];
    b.length = 30;
    for (var c = 0; c < 30; c++) b[c] = pas["Winapi.Windows"].TRect.$clone(a[c]);
    return b;
  };
  this.arrredcheckpoints = rtl.arraySetLength(null,pas["Winapi.Windows"].TRect,30);
  this.arrorangecheckpointsb = rtl.arraySetLength(null,false,30);
  this.arrorangecheckpoints$a$clone = function (a) {
    var b = [];
    b.length = 30;
    for (var c = 0; c < 30; c++) b[c] = pas["Winapi.Windows"].TRect.$clone(a[c]);
    return b;
  };
  this.arrorangecheckpoints = rtl.arraySetLength(null,pas["Winapi.Windows"].TRect,30);
});
rtl.module("program",["System","System.Classes","Vcl.Forms","Vcl.Controls","Vcl.ExtCtrls","Vcl.StdCtrls","Vcl.ComCtrls","JansenPacman3_u"],function () {
  "use strict";
  var $mod = this;
  this.Build = function () {
    var extra = null;
    pas.JansenPacman3_u.Form1 = pas.JansenPacman3_u.TForm1.$create("Create$1",[null,"Form1"]);
    pas.JansenPacman3_u.Form1.imgbackground = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.JansenPacman3_u.Form1,"imgbackground"]);
    pas.JansenPacman3_u.Form1.imgbackground.Init(0,-2,675,745);
    extra = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.JansenPacman3_u.Form1,"food27"]);
    extra.Init(203,677,28,28);
    pas.JansenPacman3_u.Form1.Shape1 = pas["Vcl.ExtCtrls"].TShape.$create("Create$1",[pas.JansenPacman3_u.Form1,"Shape1"]);
    pas.JansenPacman3_u.Form1.Shape1.Init(850,645,65,65);
    pas.JansenPacman3_u.Form1.food12 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.JansenPacman3_u.Form1,"food12"]);
    pas.JansenPacman3_u.Form1.food12.Init(217,321,28,28);
    pas.JansenPacman3_u.Form1.food11 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.JansenPacman3_u.Form1,"food11"]);
    pas.JansenPacman3_u.Form1.food11.Init(429,250,28,28);
    pas.JansenPacman3_u.Form1.food10 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.JansenPacman3_u.Form1,"food10"]);
    pas.JansenPacman3_u.Form1.food10.Init(217,252,28,28);
    pas.JansenPacman3_u.Form1.food9 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.JansenPacman3_u.Form1,"food9"]);
    pas.JansenPacman3_u.Form1.food9.Init(428,179,28,28);
    pas.JansenPacman3_u.Form1.food18 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.JansenPacman3_u.Form1,"food18"]);
    pas.JansenPacman3_u.Form1.food18.Init(146,252,28,28);
    pas.JansenPacman3_u.Form1.food21 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.JansenPacman3_u.Form1,"food21"]);
    pas.JansenPacman3_u.Form1.food21.Init(608,677,28,28);
    pas.JansenPacman3_u.Form1.food20 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.JansenPacman3_u.Form1,"food20"]);
    pas.JansenPacman3_u.Form1.food20.Init(217,464,28,28);
    pas.JansenPacman3_u.Form1.food19 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.JansenPacman3_u.Form1,"food19"]);
    pas.JansenPacman3_u.Form1.food19.Init(428,321,28,28);
    pas.JansenPacman3_u.Form1.food22 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.JansenPacman3_u.Form1,"food22"]);
    pas.JansenPacman3_u.Form1.food22.Init(466,677,28,28);
    pas.JansenPacman3_u.Form1.food26 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.JansenPacman3_u.Form1,"food26"]);
    pas.JansenPacman3_u.Form1.food26.Init(608,464,28,28);
    pas.JansenPacman3_u.Form1.food23 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.JansenPacman3_u.Form1,"food23"]);
    pas.JansenPacman3_u.Form1.food23.Init(38,677,28,28);
    pas.JansenPacman3_u.Form1.food24 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.JansenPacman3_u.Form1,"food24"]);
    pas.JansenPacman3_u.Form1.food24.Init(428,606,28,28);
    pas.JansenPacman3_u.Form1.food25 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.JansenPacman3_u.Form1,"food25"]);
    pas.JansenPacman3_u.Form1.food25.Init(217,606,28,28);
    pas.JansenPacman3_u.Form1.food17 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.JansenPacman3_u.Form1,"food17"]);
    pas.JansenPacman3_u.Form1.food17.Init(38,464,28,28);
    pas.JansenPacman3_u.Form1.food5 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.JansenPacman3_u.Form1,"food5"]);
    pas.JansenPacman3_u.Form1.food5.Init(608,180,28,28);
    pas.JansenPacman3_u.Form1.food7 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.JansenPacman3_u.Form1,"food7"]);
    pas.JansenPacman3_u.Form1.food7.Init(286,37,28,28);
    pas.JansenPacman3_u.Form1.food4 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.JansenPacman3_u.Form1,"food4"]);
    pas.JansenPacman3_u.Form1.food4.Init(499,321,28,28);
    pas.JansenPacman3_u.Form1.food1 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.JansenPacman3_u.Form1,"food1"]);
    pas.JansenPacman3_u.Form1.food1.Init(40,180,28,28);
    pas.JansenPacman3_u.Form1.food6 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.JansenPacman3_u.Form1,"food6"]);
    pas.JansenPacman3_u.Form1.food6.Init(217,179,28,28);
    pas.JansenPacman3_u.Form1.food8 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.JansenPacman3_u.Form1,"food8"]);
    pas.JansenPacman3_u.Form1.food8.Init(358,37,28,28);
    pas.JansenPacman3_u.Form1.food2 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.JansenPacman3_u.Form1,"food2"]);
    pas.JansenPacman3_u.Form1.food2.Init(38,39,28,28);
    pas.JansenPacman3_u.Form1.food3 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.JansenPacman3_u.Form1,"food3"]);
    pas.JansenPacman3_u.Form1.food3.Init(286,111,28,28);
    pas.JansenPacman3_u.Form1.food15 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.JansenPacman3_u.Form1,"food15"]);
    pas.JansenPacman3_u.Form1.food15.Init(608,37,28,28);
    pas.JansenPacman3_u.Form1.food16 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.JansenPacman3_u.Form1,"food16"]);
    pas.JansenPacman3_u.Form1.food16.Init(430,464,28,28);
    pas.JansenPacman3_u.Form1.food14 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.JansenPacman3_u.Form1,"food14"]);
    pas.JansenPacman3_u.Form1.food14.Init(358,392,28,28);
    pas.JansenPacman3_u.Form1.food28 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.JansenPacman3_u.Form1,"food28"]);
    pas.JansenPacman3_u.Form1.food28.Init(358,111,28,28);
    pas.JansenPacman3_u.Form1.imgplayer = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.JansenPacman3_u.Form1,"imgplayer"]);
    pas.JansenPacman3_u.Form1.imgplayer.Init(321,535,28,28);
    pas.JansenPacman3_u.Form1.lbleat = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.JansenPacman3_u.Form1,"lbleat"]);
    pas.JansenPacman3_u.Form1.lbleat.Init(898,558,34,20);
    pas.JansenPacman3_u.Form1.lblpoints = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.JansenPacman3_u.Form1,"lblpoints"]);
    pas.JansenPacman3_u.Form1.lblpoints.Init(702,395,99,69);
    pas.JansenPacman3_u.Form1.food13 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.JansenPacman3_u.Form1,"food13"]);
    pas.JansenPacman3_u.Form1.food13.Init(286,392,28,28);
    pas.JansenPacman3_u.Form1.Label2 = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.JansenPacman3_u.Form1,"Label2"]);
    pas.JansenPacman3_u.Form1.Label2.Init(708,690,92,45);
    pas.JansenPacman3_u.Form1.imgaquacheckpoint1 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.JansenPacman3_u.Form1,"imgaquacheckpoint1"]);
    pas.JansenPacman3_u.Form1.imgaquacheckpoint1.Init(157,558,4,19);
    pas.JansenPacman3_u.Form1.imgaquacheckpoint2 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.JansenPacman3_u.Form1,"imgaquacheckpoint2"]);
    pas.JansenPacman3_u.Form1.imgaquacheckpoint2.Init(243,535,17,9);
    pas.JansenPacman3_u.Form1.imgaquacheckpoint3 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.JansenPacman3_u.Form1,"imgaquacheckpoint3"]);
    pas.JansenPacman3_u.Form1.imgaquacheckpoint3.Init(227,631,4,17);
    pas.JansenPacman3_u.Form1.imgaquacheckpoint4 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.JansenPacman3_u.Form1,"imgaquacheckpoint4"]);
    pas.JansenPacman3_u.Form1.imgaquacheckpoint4.Init(313,618,16,7);
    pas.JansenPacman3_u.Form1.imgaquacheckpoint5 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.JansenPacman3_u.Form1,"imgaquacheckpoint5"]);
    pas.JansenPacman3_u.Form1.imgaquacheckpoint5.Init(298,701,5,14);
    pas.JansenPacman3_u.Form1.imgaquacheckpoint6 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.JansenPacman3_u.Form1,"imgaquacheckpoint6"]);
    pas.JansenPacman3_u.Form1.imgaquacheckpoint6.Init(17,690,25,5);
    pas.JansenPacman3_u.Form1.imgaquacheckpoint7 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.JansenPacman3_u.Form1,"imgaquacheckpoint7"]);
    pas.JansenPacman3_u.Form1.imgaquacheckpoint7.Init(40,585,15,23);
    pas.JansenPacman3_u.Form1.imgaquacheckpoint8 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.JansenPacman3_u.Form1,"imgaquacheckpoint8"]);
    pas.JansenPacman3_u.Form1.imgaquacheckpoint8.Init(102,618,14,7);
    pas.JansenPacman3_u.Form1.imgaquacheckpoint9 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.JansenPacman3_u.Form1,"imgaquacheckpoint9"]);
    pas.JansenPacman3_u.Form1.imgaquacheckpoint9.Init(88,525,11,10);
    pas.JansenPacman3_u.Form1.imgaquacheckpoint10 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.JansenPacman3_u.Form1,"imgaquacheckpoint10"]);
    pas.JansenPacman3_u.Form1.imgaquacheckpoint10.Init(27,548,14,5);
    pas.JansenPacman3_u.Form1.imgaquacheckpoint11 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.JansenPacman3_u.Form1,"imgaquacheckpoint11"]);
    pas.JansenPacman3_u.Form1.imgaquacheckpoint11.Init(40,451,15,15);
    pas.JansenPacman3_u.Form1.imgaquacheckpoint12 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.JansenPacman3_u.Form1,"imgaquacheckpoint12"]);
    pas.JansenPacman3_u.Form1.imgaquacheckpoint12.Init(172,476,6,7);
    pas.JansenPacman3_u.Form1.imgpinkcheckpoint1 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.JansenPacman3_u.Form1,"imgpinkcheckpoint1"]);
    pas.JansenPacman3_u.Form1.imgpinkcheckpoint1.Init(511,558,2,7);
    pas.JansenPacman3_u.Form1.imgpinkcheckpoint2 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.JansenPacman3_u.Form1,"imgpinkcheckpoint2"]);
    pas.JansenPacman3_u.Form1.imgpinkcheckpoint2.Init(417,548,13,5);
    pas.JansenPacman3_u.Form1.imgpinkcheckpoint3 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.JansenPacman3_u.Form1,"imgpinkcheckpoint3"]);
    pas.JansenPacman3_u.Form1.imgpinkcheckpoint3.Init(439,629,7,17);
    pas.JansenPacman3_u.Form1.imgpinkcheckpoint4 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.JansenPacman3_u.Form1,"imgpinkcheckpoint4"]);
    pas.JansenPacman3_u.Form1.imgpinkcheckpoint4.Init(349,618,11,7);
    pas.JansenPacman3_u.Form1.imgpinkcheckpoint5 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.JansenPacman3_u.Form1,"imgpinkcheckpoint5"]);
    pas.JansenPacman3_u.Form1.imgpinkcheckpoint5.Init(367,701,8,14);
    pas.JansenPacman3_u.Form1.imgpinkcheckpoint6 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.JansenPacman3_u.Form1,"imgpinkcheckpoint6"]);
    pas.JansenPacman3_u.Form1.imgpinkcheckpoint6.Init(634,690,15,5);
    pas.JansenPacman3_u.Form1.imgpinkcheckpoint7 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.JansenPacman3_u.Form1,"imgpinkcheckpoint7"]);
    pas.JansenPacman3_u.Form1.imgpinkcheckpoint7.Init(620,596,6,11);
    pas.JansenPacman3_u.Form1.imgpinkcheckpoint8 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.JansenPacman3_u.Form1,"imgpinkcheckpoint8"]);
    pas.JansenPacman3_u.Form1.imgpinkcheckpoint8.Init(570,618,5,7);
    pas.JansenPacman3_u.Form1.imgpinkcheckpoint9 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.JansenPacman3_u.Form1,"imgpinkcheckpoint9"]);
    pas.JansenPacman3_u.Form1.imgpinkcheckpoint9.Init(579,525,11,10);
    pas.JansenPacman3_u.Form1.imgpinkcheckpoint10 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.JansenPacman3_u.Form1,"imgpinkcheckpoint10"]);
    pas.JansenPacman3_u.Form1.imgpinkcheckpoint10.Init(634,548,17,5);
    pas.JansenPacman3_u.Form1.imgpinkcheckpoint11 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.JansenPacman3_u.Form1,"imgpinkcheckpoint11"]);
    pas.JansenPacman3_u.Form1.imgpinkcheckpoint11.Init(620,453,6,15);
    pas.JansenPacman3_u.Form1.imgpinkcheckpoint12 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.JansenPacman3_u.Form1,"imgpinkcheckpoint12"]);
    pas.JansenPacman3_u.Form1.imgpinkcheckpoint12.Init(499,476,4,7);
    pas.JansenPacman3_u.Form1.imgredcheckpoint1 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.JansenPacman3_u.Form1,"imgredcheckpoint1"]);
    pas.JansenPacman3_u.Form1.imgredcheckpoint1.Init(511,33,18,9);
    pas.JansenPacman3_u.Form1.imgredcheckpoint2 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.JansenPacman3_u.Form1,"imgredcheckpoint2"]);
    pas.JansenPacman3_u.Form1.imgredcheckpoint2.Init(631,42,14,14);
    pas.JansenPacman3_u.Form1.imgredcheckpoint3 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.JansenPacman3_u.Form1,"imgredcheckpoint3"]);
    pas.JansenPacman3_u.Form1.imgredcheckpoint3.Init(620,205,16,17);
    pas.JansenPacman3_u.Form1.imgredcheckpoint4 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.JansenPacman3_u.Form1,"imgredcheckpoint4"]);
    pas.JansenPacman3_u.Form1.imgredcheckpoint4.Init(484,180,19,17);
    pas.JansenPacman3_u.Form1.imgredcheckpoint5 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.JansenPacman3_u.Form1,"imgredcheckpoint5"]);
    pas.JansenPacman3_u.Form1.imgredcheckpoint5.Init(501,347,12,9);
    pas.JansenPacman3_u.Form1.imgredcheckpoint6 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.JansenPacman3_u.Form1,"imgredcheckpoint6"]);
    pas.JansenPacman3_u.Form1.imgredcheckpoint6.Init(412,333,20,7);
    pas.JansenPacman3_u.Form1.imgredcheckpoint7 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.JansenPacman3_u.Form1,"imgredcheckpoint7"]);
    pas.JansenPacman3_u.Form1.imgredcheckpoint7.Init(439,418,7,13);
    pas.JansenPacman3_u.Form1.imgredcheckpoint8 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.JansenPacman3_u.Form1,"imgredcheckpoint8"]);
    pas.JansenPacman3_u.Form1.imgredcheckpoint8.Init(207,395,14,17);
    pas.JansenPacman3_u.Form1.imgredcheckpoint9 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.JansenPacman3_u.Form1,"imgredcheckpoint9"]);
    pas.JansenPacman3_u.Form1.imgredcheckpoint9.Init(227,242,4,12);
    pas.JansenPacman3_u.Form1.imgredcheckpoint10 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.JansenPacman3_u.Form1,"imgredcheckpoint10"]);
    pas.JansenPacman3_u.Form1.imgredcheckpoint10.Init(384,262,11,7);
    pas.JansenPacman3_u.Form1.imgredcheckpoint11 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.JansenPacman3_u.Form1,"imgredcheckpoint11"]);
    pas.JansenPacman3_u.Form1.imgredcheckpoint11.Init(367,171,8,11);
    pas.JansenPacman3_u.Form1.imgredcheckpoint12 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.JansenPacman3_u.Form1,"imgredcheckpoint12"]);
    pas.JansenPacman3_u.Form1.imgredcheckpoint12.Init(456,192,12,5);
    pas.JansenPacman3_u.Form1.imgredcheckpoint13 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.JansenPacman3_u.Form1,"imgredcheckpoint13"]);
    pas.JansenPacman3_u.Form1.imgredcheckpoint13.Init(439,95,7,15);
    pas.JansenPacman3_u.Form1.imgredcheckpoint14 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.JansenPacman3_u.Form1,"imgredcheckpoint14"]);
    pas.JansenPacman3_u.Form1.imgredcheckpoint14.Init(526,123,14,12);
    pas.JansenPacman3_u.Form1.imgorangecheckpoint1 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.JansenPacman3_u.Form1,"imgorangecheckpoint1"]);
    pas.JansenPacman3_u.Form1.imgorangecheckpoint1.Init(157,26,4,16);
    pas.JansenPacman3_u.Form1.imgorangecheckpoint2 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.JansenPacman3_u.Form1,"imgorangecheckpoint2"]);
    pas.JansenPacman3_u.Form1.imgorangecheckpoint2.Init(23,42,21,14);
    pas.JansenPacman3_u.Form1.imgorangecheckpoint3 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.JansenPacman3_u.Form1,"imgorangecheckpoint3"]);
    pas.JansenPacman3_u.Form1.imgorangecheckpoint3.Init(40,205,15,15);
    pas.JansenPacman3_u.Form1.imgorangecheckpoint4 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.JansenPacman3_u.Form1,"imgorangecheckpoint4"]);
    pas.JansenPacman3_u.Form1.imgorangecheckpoint4.Init(170,192,15,15);
    pas.JansenPacman3_u.Form1.imgorangecheckpoint5 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.JansenPacman3_u.Form1,"imgorangecheckpoint5"]);
    pas.JansenPacman3_u.Form1.imgorangecheckpoint5.Init(157,346,4,11);
    pas.JansenPacman3_u.Form1.imgorangecheckpoint6 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.JansenPacman3_u.Form1,"imgorangecheckpoint6"]);
    pas.JansenPacman3_u.Form1.imgorangecheckpoint6.Init(242,333,17,16);
    pas.JansenPacman3_u.Form1.imgorangecheckpoint7 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.JansenPacman3_u.Form1,"imgorangecheckpoint7"]);
    pas.JansenPacman3_u.Form1.imgorangecheckpoint7.Init(227,418,18,11);
    pas.JansenPacman3_u.Form1.imgorangecheckpoint8 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.JansenPacman3_u.Form1,"imgorangecheckpoint8"]);
    pas.JansenPacman3_u.Form1.imgorangecheckpoint8.Init(452,395,12,17);
    pas.JansenPacman3_u.Form1.imgorangecheckpoint9 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.JansenPacman3_u.Form1,"imgorangecheckpoint9"]);
    pas.JansenPacman3_u.Form1.imgorangecheckpoint9.Init(430,242,31,12);
    pas.JansenPacman3_u.Form1.imgorangecheckpoint10 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.JansenPacman3_u.Form1,"imgorangecheckpoint10"]);
    pas.JansenPacman3_u.Form1.imgorangecheckpoint10.Init(273,262,16,7);
    pas.JansenPacman3_u.Form1.imgorangecheckpoint11 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.JansenPacman3_u.Form1,"imgorangecheckpoint11"]);
    pas.JansenPacman3_u.Form1.imgorangecheckpoint11.Init(298,166,5,16);
    pas.JansenPacman3_u.Form1.imgorangecheckpoint12 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.JansenPacman3_u.Form1,"imgorangecheckpoint12"]);
    pas.JansenPacman3_u.Form1.imgorangecheckpoint12.Init(207,192,14,15);
    pas.JansenPacman3_u.Form1.imgorangecheckpoint13 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.JansenPacman3_u.Form1,"imgorangecheckpoint13"]);
    pas.JansenPacman3_u.Form1.imgorangecheckpoint13.Init(227,95,4,16);
    pas.JansenPacman3_u.Form1.imgorangecheckpoint14 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.JansenPacman3_u.Form1,"imgorangecheckpoint14"]);
    pas.JansenPacman3_u.Form1.imgorangecheckpoint14.Init(137,123,14,12);
    pas.JansenPacman3_u.Form1.lbltime = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.JansenPacman3_u.Form1,"lbltime"]);
    pas.JansenPacman3_u.Form1.lbltime.Init(681,8,150,74);
    pas.JansenPacman3_u.Form1.Image1 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.JansenPacman3_u.Form1,"Image1"]);
    pas.JansenPacman3_u.Form1.Image1.Init(675,178,161,100);
    pas.JansenPacman3_u.Form1.Label3 = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.JansenPacman3_u.Form1,"Label3"]);
    pas.JansenPacman3_u.Form1.Label3.Init(749,183,19,33);
    pas.JansenPacman3_u.Form1.Label4 = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.JansenPacman3_u.Form1,"Label4"]);
    pas.JansenPacman3_u.Form1.Label4.Init(697,234,13,33);
    pas.JansenPacman3_u.Form1.Label5 = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.JansenPacman3_u.Form1,"Label5"]);
    pas.JansenPacman3_u.Form1.Label5.Init(750,234,13,33);
    pas.JansenPacman3_u.Form1.Label6 = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.JansenPacman3_u.Form1,"Label6"]);
    pas.JansenPacman3_u.Form1.Label6.Init(801,237,15,33);
    pas.JansenPacman3_u.Form1.Label7 = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.JansenPacman3_u.Form1,"Label7"]);
    pas.JansenPacman3_u.Form1.Label7.Init(693,262,23,13);
    pas.JansenPacman3_u.Form1.Label8 = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.JansenPacman3_u.Form1,"Label8"]);
    pas.JansenPacman3_u.Form1.Label8.Init(752,262,11,13);
    pas.JansenPacman3_u.Form1.Label9 = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.JansenPacman3_u.Form1,"Label9"]);
    pas.JansenPacman3_u.Form1.Label9.Init(752,212,14,13);
    pas.JansenPacman3_u.Form1.Label10 = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.JansenPacman3_u.Form1,"Label10"]);
    pas.JansenPacman3_u.Form1.Label10.Init(799,263,24,13);
    pas.JansenPacman3_u.Form1.Label11 = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.JansenPacman3_u.Form1,"Label11"]);
    pas.JansenPacman3_u.Form1.Label11.Init(684,139,147,33);
    pas.JansenPacman3_u.Form1.Label12 = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.JansenPacman3_u.Form1,"Label12"]);
    pas.JansenPacman3_u.Form1.Label12.Init(678,502,157,61);
    pas.JansenPacman3_u.Form1.Image3 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.JansenPacman3_u.Form1,"Image3"]);
    pas.JansenPacman3_u.Form1.Image3.Init(724,505,16,16);
    pas.JansenPacman3_u.Form1.Label13 = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.JansenPacman3_u.Form1,"Label13"]);
    pas.JansenPacman3_u.Form1.Label13.Init(708,473,89,23);
    pas.JansenPacman3_u.Form1.Image4 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.JansenPacman3_u.Form1,"Image4"]);
    pas.JansenPacman3_u.Form1.Image4.Init(784,525,16,16);
    pas.JansenPacman3_u.Form1.orangeghost = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.JansenPacman3_u.Form1,"orangeghost"]);
    pas.JansenPacman3_u.Form1.orangeghost.Init(146,107,28,28);
    pas.JansenPacman3_u.Form1.redghost = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.JansenPacman3_u.Form1,"redghost"]);
    pas.JansenPacman3_u.Form1.redghost.Init(501,107,28,28);
    pas.JansenPacman3_u.Form1.aquaghost = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.JansenPacman3_u.Form1,"aquaghost"]);
    pas.JansenPacman3_u.Form1.aquaghost.Init(147,464,28,28);
    pas.JansenPacman3_u.Form1.pinkghost = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.JansenPacman3_u.Form1,"pinkghost"]);
    pas.JansenPacman3_u.Form1.pinkghost.Init(501,464,28,28);
    pas.JansenPacman3_u.Form1.Button1 = pas["Vcl.StdCtrls"].TButton.$create("Create$1",[pas.JansenPacman3_u.Form1,"Button1"]);
    pas.JansenPacman3_u.Form1.Button1.Init(859,427,75,25);
    pas.JansenPacman3_u.Form1.Button1.OnClick = rtl.createCallback(pas.JansenPacman3_u.Form1,"Button1Click");
    pas.JansenPacman3_u.Form1.Button2 = pas["Vcl.StdCtrls"].TButton.$create("Create$1",[pas.JansenPacman3_u.Form1,"Button2"]);
    pas.JansenPacman3_u.Form1.Button2.Init(878,582,75,25);
    pas.JansenPacman3_u.Form1.Button2.OnClick = rtl.createCallback(pas.JansenPacman3_u.Form1,"Button2Click");
    pas.JansenPacman3_u.Form1.Button3 = pas["Vcl.StdCtrls"].TButton.$create("Create$1",[pas.JansenPacman3_u.Form1,"Button3"]);
    pas.JansenPacman3_u.Form1.Button3.Init(850,582,75,25);
    pas.JansenPacman3_u.Form1.Button3.OnClick = rtl.createCallback(pas.JansenPacman3_u.Form1,"Button3Click");
    pas.JansenPacman3_u.Form1.btnanimation = pas["Vcl.StdCtrls"].TButton.$create("Create$1",[pas.JansenPacman3_u.Form1,"btnanimation"]);
    pas.JansenPacman3_u.Form1.btnanimation.Init(898,476,59,25);
    pas.JansenPacman3_u.Form1.btnstart = pas["Vcl.StdCtrls"].TButton.$create("Create$1",[pas.JansenPacman3_u.Form1,"btnstart"]);
    pas.JansenPacman3_u.Form1.btnstart.Init(676,284,159,105);
    pas.JansenPacman3_u.Form1.btnstart.OnClick = rtl.createCallback(pas.JansenPacman3_u.Form1,"btnstartClick");
    pas.JansenPacman3_u.Form1.pnllose = pas["Vcl.ExtCtrls"].TPanel.$create("Create$1",[pas.JansenPacman3_u.Form1,"pnllose"]);
    pas.JansenPacman3_u.Form1.pnllose.Init(895,-6,187,231);
    pas.JansenPacman3_u.Form1.Image2 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.JansenPacman3_u.Form1,"Image2"]);
    pas.JansenPacman3_u.Form1.Image2.Init(30,48,137,133);
    pas.JansenPacman3_u.Form1.Label1 = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.JansenPacman3_u.Form1,"Label1"]);
    pas.JansenPacman3_u.Form1.Label1.Init(1,1,185,41);
    pas.JansenPacman3_u.Form1.Button4 = pas["Vcl.StdCtrls"].TButton.$create("Create$1",[pas.JansenPacman3_u.Form1,"Button4"]);
    pas.JansenPacman3_u.Form1.Button4.Init(1,182,185,48);
    pas.JansenPacman3_u.Form1.Button4.OnClick = rtl.createCallback(pas.JansenPacman3_u.Form1,"Button4Click");
    pas.JansenPacman3_u.Form1.pbtime = pas["Vcl.ComCtrls"].TProgressBar.$create("Create$1",[pas.JansenPacman3_u.Form1,"pbtime"]);
    pas.JansenPacman3_u.Form1.pbtime.Init(681,88,150,37);
    pas.JansenPacman3_u.Form1.TmrFlyanimation = pas["Vcl.ExtCtrls"].TTimer.$create("Create$1",[pas.JansenPacman3_u.Form1,"TmrFlyanimation"]);
    pas.JansenPacman3_u.Form1.TmrFlyanimation.Interval = 200;
    pas.JansenPacman3_u.Form1.TmrFlyanimation.OnTimer = rtl.createCallback(pas.JansenPacman3_u.Form1,"TmrFlyanimationTimer");
    pas.JansenPacman3_u.Form1.tmrmove = pas["Vcl.ExtCtrls"].TTimer.$create("Create$1",[pas.JansenPacman3_u.Form1,"tmrmove"]);
    pas.JansenPacman3_u.Form1.tmrmove.Interval = 15;
    pas.JansenPacman3_u.Form1.tmrmove.OnTimer = rtl.createCallback(pas.JansenPacman3_u.Form1,"tmrmoveTimer");
    pas.JansenPacman3_u.Form1.tmraquaanimation = pas["Vcl.ExtCtrls"].TTimer.$create("Create$1",[pas.JansenPacman3_u.Form1,"tmraquaanimation"]);
    pas.JansenPacman3_u.Form1.tmraquaanimation.Interval = 12;
    pas.JansenPacman3_u.Form1.tmraquaanimation.OnTimer = rtl.createCallback(pas.JansenPacman3_u.Form1,"tmraquaanimationTimer");
    pas.JansenPacman3_u.Form1.tmrmove2 = pas["Vcl.ExtCtrls"].TTimer.$create("Create$1",[pas.JansenPacman3_u.Form1,"tmrmove2"]);
    pas.JansenPacman3_u.Form1.tmrmove2.Interval = 15;
    pas.JansenPacman3_u.Form1.tmrmove2.OnTimer = rtl.createCallback(pas.JansenPacman3_u.Form1,"tmrmoveTimer");
    pas.JansenPacman3_u.Form1.tmrpinkanimation = pas["Vcl.ExtCtrls"].TTimer.$create("Create$1",[pas.JansenPacman3_u.Form1,"tmrpinkanimation"]);
    pas.JansenPacman3_u.Form1.tmrpinkanimation.Interval = 13;
    pas.JansenPacman3_u.Form1.tmrpinkanimation.OnTimer = rtl.createCallback(pas.JansenPacman3_u.Form1,"tmrpinkanimationTimer");
    pas.JansenPacman3_u.Form1.tmrredanimation = pas["Vcl.ExtCtrls"].TTimer.$create("Create$1",[pas.JansenPacman3_u.Form1,"tmrredanimation"]);
    pas.JansenPacman3_u.Form1.tmrredanimation.Interval = 12;
    pas.JansenPacman3_u.Form1.tmrredanimation.OnTimer = rtl.createCallback(pas.JansenPacman3_u.Form1,"tmrredanimationTimer");
    pas.JansenPacman3_u.Form1.tmrorangeanimation = pas["Vcl.ExtCtrls"].TTimer.$create("Create$1",[pas.JansenPacman3_u.Form1,"tmrorangeanimation"]);
    pas.JansenPacman3_u.Form1.tmrorangeanimation.Interval = 12;
    pas.JansenPacman3_u.Form1.tmrorangeanimation.OnTimer = rtl.createCallback(pas.JansenPacman3_u.Form1,"tmrorangeanimationTimer");
    pas.JansenPacman3_u.Form1.tmrCountdown = pas["Vcl.ExtCtrls"].TTimer.$create("Create$1",[pas.JansenPacman3_u.Form1,"tmrCountdown"]);
    pas.JansenPacman3_u.Form1.tmrCountdown.Interval = 1000;
    pas.JansenPacman3_u.Form1.tmrCountdown.OnTimer = rtl.createCallback(pas.JansenPacman3_u.Form1,"tmrCountdownTimer");
    pas.JansenPacman3_u.Form1.OnActivate = rtl.createCallback(pas.JansenPacman3_u.Form1,"FormActivate");
    pas.JansenPacman3_u.Form1.OnKeyPress = rtl.createCallback(pas.JansenPacman3_u.Form1,"FormKeyPress");
    pas.JansenPacman3_u.Form1.OnKeyUp = rtl.createCallback(pas.JansenPacman3_u.Form1,"FormKeyUp");
  };
  $mod.$main = function () {
    $mod.Build();
    window.FORM = pas['JansenPacman3_u'].Form1;
  };
});
