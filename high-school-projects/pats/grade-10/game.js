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
  this.Copy = function (S, Index, Size) {
    if (Index<1) Index = 1;
    return (Size>0) ? S.substring(Index-1,Index+Size-1) : "";
  };
  this.Copy$1 = function (S, Index) {
    if (Index<1) Index = 1;
    return S.substr(Index-1);
  };
  this.Delete = function (S, Index, Size) {
    var h = "";
    if ((Index < 1) || (Index > S.get().length) || (Size <= 0)) return;
    h = S.get();
    S.set($mod.Copy(h,1,Index - 1) + $mod.Copy$1(h,Index + Size));
  };
  this.Pos = function (Search, InString) {
    return InString.indexOf(Search)+1;
  };
  this.Insert = function (Insertion, Target, Index) {
    var t = "";
    if (Insertion === "") return;
    t = Target.get();
    if (Index < 1) {
      Target.set(Insertion + t)}
     else if (Index > t.length) {
      Target.set(t + Insertion)}
     else Target.set($mod.Copy(t,1,Index - 1) + Insertion + $mod.Copy(t,Index,t.length));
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
      this.Name = "";
    };
    this.Create$1 = function (AOwner) {
      return this;
    };
  });
  rtl.createClass(this,"TStrings",pas.System.TObject,function () {
    this.$init = function () {
      pas.System.TObject.$init.call(this);
      this.H = undefined;
    };
    this.GetCount = function () {
      var Result = 0;
      return VCL.lines(this.H).length;
      return Result;
    };
    this.GetLine = function (i) {
      var Result = "";
      return VCL.lines(this.H)[i];
      return Result;
    };
    this.Add = function (s) {
      VCL.addLine(this.H, s);
    };
    this.Clear = function () {
      VCL.clearLines(this.H);
    };
  });
});
rtl.module("System.SysUtils",["System"],function () {
  "use strict";
  var $mod = this;
  rtl.createClass(this,"TextFile",pas.System.TObject,function () {
  });
  this.AssignFile = function (f, n) {
    f.set($mod.TextFile.$create("Create"));
    f.get().F = {name: n};
  };
  this.Reset = function (f) {
    FS.reset(f.F);
  };
  this.Rewrite = function (f) {
    FS.rewrite(f.F);
  };
  this.Append = function (f) {
    FS.append(f.F);
  };
  this.Readln = function (f, s) {
    s.set(FS.readln(f.F));
  };
  this.Writeln = function (f, s) {
    FS.writeln(f.F, s);
  };
  this.Eof = function (f) {
    var Result = false;
    return FS.eof(f.F);
    return Result;
  };
  this.CloseFile = function (f) {
  };
  this.FileExists = function (n) {
    var Result = false;
    return FS.exists(n);
    return Result;
  };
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
  this.UpperCase = function (s) {
    var Result = "";
    return s.toUpperCase();
    return Result;
  };
  this.Date = function () {
    var Result = 0.0;
    return VCL.today();
    return Result;
  };
  this.DateToStr = function (d) {
    var Result = "";
    return VCL.dstr(d);
    return Result;
  };
  this.StrToDate = function (s) {
    var Result = 0.0;
    return VCL.sdate(s);
    return Result;
  };
  this.Sleep = function (ms) {
    return VCL.sleep(ms);
  };
  this.Beep = function () {
  };
  this.Randomize = function () {
  };
});
rtl.module("Vcl.Graphics",["System"],function () {
  "use strict";
  var $mod = this;
  this.clRed = 0xFF;
  this.clGreen = 0x8000;
  this.clLime = 0xFF00;
  this.clYellow = 0xFFFF;
  this.clBlue = 0xFF0000;
  this.clPurple = 0x800080;
  this.clWhite = 0xFFFFFF;
  this.clWebMagenta = 0xFF00FF;
  this.clWebYellowGreen = 0x32CD9A;
  this.clWebOrange = 0xA5FF;
  this.clWebSkyBlue = 0xEBCE87;
  this.clWebLimeGreen = 0x32CD32;
  this.TFontStyle = {"0": "fsBold", fsBold: 0, "1": "fsItalic", fsItalic: 1, "2": "fsUnderline", fsUnderline: 2, "3": "fsStrikeOut", fsStrikeOut: 3};
  rtl.createClass(this,"TFont",pas.System.TObject,function () {
    this.$init = function () {
      pas.System.TObject.$init.call(this);
      this.H = undefined;
    };
    this.SetColor = function (v) {
      VCL.set(this.H, 'fontColor', v);
    };
  });
  rtl.createClass(this,"TTextAttributes",pas.System.TObject,function () {
    this.$init = function () {
      pas.System.TObject.$init.call(this);
      this.H = undefined;
    };
    this.SetColor = function (v) {
      VCL.attr(this.H, 'color', v);
    };
    this.SetSize = function (v) {
      VCL.attr(this.H, 'size', v);
    };
    this.SetStyle = function (v) {
      var b = false;
      b = $mod.TFontStyle.fsBold in v;
      VCL.attr(this.H, 'bold', b);
    };
  });
  rtl.createClass(this,"TPicture",pas.System.TObject,function () {
    this.$init = function () {
      pas.System.TObject.$init.call(this);
      this.H = undefined;
      this.Key = "";
    };
    this.LoadFromFile = function (f) {
      VCL.load(this.H, this.Key, f);
    };
  });
});
rtl.module("Vcl.Controls",["System","System.Classes","Vcl.Graphics"],function () {
  "use strict";
  var $mod = this;
  this.TMouseButton = {"0": "mbLeft", mbLeft: 0, "1": "mbRight", mbRight: 1, "2": "mbMiddle", mbMiddle: 2};
  this.TCursor = {"0": "crDefault", crDefault: 0, "1": "crHandPoint", crHandPoint: 1, "2": "crHelp", crHelp: 2};
  rtl.createClass(this,"TControl",pas["System.Classes"].TComponent,function () {
    this.$init = function () {
      pas["System.Classes"].TComponent.$init.call(this);
      this.H = undefined;
      this.Font = null;
      this.OnClick = null;
      this.OnMouseEnter = null;
      this.OnMouseLeave = null;
      this.OnMouseDown = null;
      this.OnMouseUp = null;
    };
    this.$final = function () {
      this.Font = undefined;
      this.OnClick = undefined;
      this.OnMouseEnter = undefined;
      this.OnMouseLeave = undefined;
      this.OnMouseDown = undefined;
      this.OnMouseUp = undefined;
      pas["System.Classes"].TComponent.$final.call(this);
    };
    this.GetI = function (k) {
      var Result = 0;
      return this.H[k];
      return Result;
    };
    this.GetS = function (k) {
      var Result = "";
      return this.H[k] || '';
      return Result;
    };
    this.Put = function (k, v) {
      VCL.set(this.H, k, v);
    };
    this.GetHeight = function () {
      var Result = 0;
      Result = this.GetI("h");
      return Result;
    };
    this.SetHeight = function (v) {
    };
    this.GetWidth = function () {
      var Result = 0;
      Result = this.GetI("w");
      return Result;
    };
    this.SetVisible = function (v) {
      this.Put("visible",v);
    };
    this.SetEnabled = function (v) {
      this.Put("enabled",v);
    };
    this.SetColor = function (v) {
      this.Put("color",v);
    };
    this.GetCaption = function () {
      var Result = "";
      Result = this.GetS("text");
      return Result;
    };
    this.SetCaption = function (v) {
      this.Put("text",v);
    };
    this.SetHint = function (v) {
      this.Put("hint",v);
    };
    this.SetShowHint = function (v) {
      this.Put("showHint",v);
    };
    this.SetCursor = function (v) {
      var i = 0;
      i = v;
      this.Put("cursor",i);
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
  });
});
rtl.module("Vcl.Forms",["System","System.Classes","Vcl.Controls"],function () {
  "use strict";
  var $mod = this;
  this.TCloseAction = {"0": "caNone", caNone: 0, "1": "caHide", caHide: 1, "2": "caFree", caFree: 2, "3": "caMinimize", caMinimize: 3};
  rtl.createClass(this,"TConstraints",pas.System.TObject,function () {
    this.$init = function () {
      pas.System.TObject.$init.call(this);
      this.MaxHeight = 0;
      this.MaxWidth = 0;
      this.MinHeight = 0;
      this.MinWidth = 0;
    };
  });
  rtl.createClass(this,"TForm",pas["Vcl.Controls"].TControl,function () {
    this.$init = function () {
      pas["Vcl.Controls"].TControl.$init.call(this);
      this.OnActivate = null;
      this.OnClose = null;
      this.Constraints = null;
    };
    this.$final = function () {
      this.OnActivate = undefined;
      this.OnClose = undefined;
      this.Constraints = undefined;
      pas["Vcl.Controls"].TControl.$final.call(this);
    };
    this.Kind = function () {
      var Result = "";
      Result = "form";
      return Result;
    };
    this.Create$1 = function (AOwner) {
      pas["Vcl.Controls"].TControl.Create$1.call(this,AOwner);
      this.Constraints = $mod.TConstraints.$create("Create");
      return this;
    };
    this.ShowModal = function () {
      return VCL.showModal(this);
    };
    this.Close = function () {
      this.DoClose();
      VCL.close(this);
    };
    this.DoClose = function () {
      var a = 0;
      a = $mod.TCloseAction.caHide;
      if (this.OnClose != null) this.OnClose(this,{get: function () {
          return a;
        }, set: function (v) {
          a = v;
        }});
    };
  });
  rtl.createClass(this,"TApplication",pas.System.TObject,function () {
    this.ProcessMessages = function () {
    };
  });
  this.Application = null;
  $mod.$init = function () {
    $mod.Application = $mod.TApplication.$create("Create");
  };
});
rtl.module("Vcl.Dialogs",["System"],function () {
  "use strict";
  var $mod = this;
  this.TMsgDlgType = {"0": "mtWarning", mtWarning: 0, "1": "mtError", mtError: 1, "2": "mtInformation", mtInformation: 2, "3": "mtConfirmation", mtConfirmation: 3, "4": "mtCustom", mtCustom: 4};
  this.TMsgDlgBtn = {"0": "mbYes", mbYes: 0, "1": "mbNo", mbNo: 1, "2": "mbOK", mbOK: 2, "3": "mbCancel", mbCancel: 3};
  this.mrYes = 6;
  this.MessageDlg = function (Msg, DlgType, Buttons, HelpCtx) {
    var Result = 0;
    return VCL.confirm(Msg);
    return Result;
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
      if (v === null) VCL.set(this.H, 'pic', '');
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
      this.FPicture.Key = "pic";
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
  rtl.createClass(this,"TRadioGroup",pas["Vcl.Controls"].TControl,function () {
    this.GetIdx = function () {
      var Result = 0;
      return this.H.index === undefined ? -1 : this.H.index;
      return Result;
    };
    this.SetIdx = function (v) {
      VCL.set(this.H, 'index', v);
    };
    this.Kind = function () {
      var Result = "";
      Result = "radio";
      return Result;
    };
  });
  rtl.createClass(this,"TTimer",pas["System.Classes"].TComponent,function () {
    this.$init = function () {
      pas["System.Classes"].TComponent.$init.call(this);
      this.Enabled = false;
    };
  });
});
rtl.module("Vcl.StdCtrls",["System","System.Classes","Vcl.Graphics","Vcl.Controls"],function () {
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
    this.Kind = function () {
      var Result = "";
      Result = "label";
      return Result;
    };
  });
  rtl.createClass(this,"TStaticText",pas["Vcl.Controls"].TControl,function () {
    this.Kind = function () {
      var Result = "";
      Result = "static";
      return Result;
    };
  });
  rtl.createClass(this,"TEdit",pas["Vcl.Controls"].TControl,function () {
    this.$init = function () {
      pas["Vcl.Controls"].TControl.$init.call(this);
      this.OnChange = null;
      this.OnExit = null;
    };
    this.$final = function () {
      this.OnChange = undefined;
      this.OnExit = undefined;
      pas["Vcl.Controls"].TControl.$final.call(this);
    };
    this.GetText = function () {
      var Result = "";
      return this.H.input.value;
      return Result;
    };
    this.SetText = function (v) {
      VCL.setText(this.H, v);
    };
    this.SetPasswordChar = function (v) {
      this.H.input.type = v === '\0' ? 'text' : 'password';
    };
    this.SetSelStart = function (v) {
      VCL.caret(this.H, v);
    };
    this.Kind = function () {
      var Result = "";
      Result = "edit";
      return Result;
    };
    this.SetFocus = function () {
      this.H.input.focus();
    };
    this.Clear = function () {
      this.SetText("");
    };
  });
  rtl.createClass(this,"TMemo",pas["Vcl.Controls"].TControl,function () {
    this.$init = function () {
      pas["Vcl.Controls"].TControl.$init.call(this);
      this.Lines = null;
    };
    this.$final = function () {
      this.Lines = undefined;
      pas["Vcl.Controls"].TControl.$final.call(this);
    };
    this.Kind = function () {
      var Result = "";
      Result = "memo";
      return Result;
    };
    this.Create$1 = function (AOwner) {
      pas["Vcl.Controls"].TControl.Create$1.call(this,AOwner);
      this.Lines = pas["System.Classes"].TStrings.$create("Create");
      this.Lines.H = this.H;
      return this;
    };
  });
});
rtl.module("Vcl.Buttons",["System","System.Classes","Vcl.Graphics","Vcl.Controls"],function () {
  "use strict";
  var $mod = this;
  rtl.createClass(this,"TBitBtn",pas["Vcl.Controls"].TControl,function () {
    this.$init = function () {
      pas["Vcl.Controls"].TControl.$init.call(this);
      this.Glyph = null;
    };
    this.$final = function () {
      this.Glyph = undefined;
      pas["Vcl.Controls"].TControl.$final.call(this);
    };
    this.Kind = function () {
      var Result = "";
      Result = "bitbtn";
      return Result;
    };
    this.Create$1 = function (AOwner) {
      pas["Vcl.Controls"].TControl.Create$1.call(this,AOwner);
      this.Glyph = pas["Vcl.Graphics"].TPicture.$create("Create");
      this.Glyph.H = this.H;
      this.Glyph.Key = "glyph";
      return this;
    };
  });
});
rtl.module("Vcl.ComCtrls",["System","System.Classes","System.SysUtils","Vcl.Graphics","Vcl.Controls","Vcl.StdCtrls"],function () {
  "use strict";
  var $mod = this;
  rtl.createClass(this,"TTabSheet",pas["Vcl.Controls"].TControl,function () {
    this.SetTabVisible = function (v) {
    };
    this.Kind = function () {
      var Result = "";
      Result = "sheet";
      return Result;
    };
  });
  rtl.createClass(this,"TPageControl",pas["Vcl.Controls"].TControl,function () {
    this.$init = function () {
      pas["Vcl.Controls"].TControl.$init.call(this);
      this.FPage = null;
    };
    this.$final = function () {
      this.FPage = undefined;
      pas["Vcl.Controls"].TControl.$final.call(this);
    };
    this.SetActivePage = function (v) {
      this.FPage = v;
      VCL.page(this.H, v.H);
    };
    this.Kind = function () {
      var Result = "";
      Result = "pages";
      return Result;
    };
  });
  rtl.createClass(this,"TDateTimePicker",pas["Vcl.Controls"].TControl,function () {
    this.GetDate = function () {
      var Result = 0.0;
      return VCL.sdate(this.H.input.value.replaceAll('-', '/'));
      return Result;
    };
    this.SetDate = function (v) {
      this.H.input.value = VCL.dstr(v).replaceAll('/', '-');
    };
    this.Kind = function () {
      var Result = "";
      Result = "date";
      return Result;
    };
  });
  rtl.createClass(this,"TParaAttributes",pas.System.TObject,function () {
    this.$init = function () {
      pas.System.TObject.$init.call(this);
      this.H = undefined;
    };
    this.SetTabCount = function (v) {
    };
    this.SetTab = function (i, v) {
      VCL.set(this.H, 'tab', v);
    };
  });
  rtl.createClass(this,"TRichEdit",pas["Vcl.Controls"].TControl,function () {
    this.$init = function () {
      pas["Vcl.Controls"].TControl.$init.call(this);
      this.Lines = null;
      this.SelAttributes = null;
      this.Paragraph = null;
    };
    this.$final = function () {
      this.Lines = undefined;
      this.SelAttributes = undefined;
      this.Paragraph = undefined;
      pas["Vcl.Controls"].TControl.$final.call(this);
    };
    this.Kind = function () {
      var Result = "";
      Result = "rich";
      return Result;
    };
    this.Create$1 = function (AOwner) {
      pas["Vcl.Controls"].TControl.Create$1.call(this,AOwner);
      this.Lines = pas["System.Classes"].TStrings.$create("Create");
      this.Lines.H = this.H;
      this.SelAttributes = pas["Vcl.Graphics"].TTextAttributes.$create("Create");
      this.SelAttributes.H = this.H;
      this.Paragraph = $mod.TParaAttributes.$create("Create");
      this.Paragraph.H = this.H;
      return this;
    };
  });
});
rtl.module("Vcl.MPlayer",["System","System.Classes","Vcl.Controls"],function () {
  "use strict";
  var $mod = this;
  rtl.createClass(this,"TMediaPlayer",pas["Vcl.Controls"].TControl,function () {
    this.Play = function () {
    };
    this.Pause = function () {
    };
  });
});
rtl.module("Errormessage_u",["System","System.SysUtils","System.Classes","Vcl.Graphics","Vcl.Controls","Vcl.Forms","Vcl.Dialogs","Vcl.StdCtrls","Vcl.Buttons","Vcl.ComCtrls","Vcl.ExtCtrls"],function () {
  "use strict";
  var $mod = this;
  rtl.createClass(this,"TfrmErrormessage",pas["Vcl.Forms"].TForm,function () {
    this.$init = function () {
      pas["Vcl.Forms"].TForm.$init.call(this);
      this.btnOK = null;
      this.lblError = null;
    };
    this.$final = function () {
      this.btnOK = undefined;
      this.lblError = undefined;
      pas["Vcl.Forms"].TForm.$final.call(this);
    };
    this.btnOKClick = function (Sender) {
      this.Close();
    };
  });
  this.frmErrormessage = null;
},["PAT_u"]);
rtl.module("Captcha_u",["System","System.SysUtils","System.Classes","Vcl.Graphics","Vcl.Controls","Vcl.Forms","Vcl.Dialogs","Vcl.StdCtrls","Vcl.Buttons","Vcl.ExtCtrls","Vcl.ComCtrls"],function () {
  "use strict";
  var $mod = this;
  rtl.createClass(this,"Tfrmcaptcha",pas["Vcl.Forms"].TForm,function () {
    this.$init = function () {
      pas["Vcl.Forms"].TForm.$init.call(this);
      this.pcCaptcha = null;
      this.tsIntro = null;
      this.imgcaptchabg = null;
      this.lblChallenge = null;
      this.btnCaptcha = null;
      this.tsCaptcha = null;
      this.imgCaptcha = null;
      this.img1 = null;
      this.img2 = null;
      this.img3 = null;
      this.img5 = null;
      this.img6 = null;
      this.img4 = null;
      this.img9 = null;
      this.img7 = null;
      this.img8 = null;
      this.pnlVoldemort = null;
      this.lblvoldermort = null;
      this.pnlUser = null;
      this.lbluser = null;
      this.imgUser = null;
      this.btnCont = null;
      this.lblexplain = null;
      this.imgvoldemort = null;
    };
    this.$final = function () {
      this.pcCaptcha = undefined;
      this.tsIntro = undefined;
      this.imgcaptchabg = undefined;
      this.lblChallenge = undefined;
      this.btnCaptcha = undefined;
      this.tsCaptcha = undefined;
      this.imgCaptcha = undefined;
      this.img1 = undefined;
      this.img2 = undefined;
      this.img3 = undefined;
      this.img5 = undefined;
      this.img6 = undefined;
      this.img4 = undefined;
      this.img9 = undefined;
      this.img7 = undefined;
      this.img8 = undefined;
      this.pnlVoldemort = undefined;
      this.lblvoldermort = undefined;
      this.pnlUser = undefined;
      this.lbluser = undefined;
      this.imgUser = undefined;
      this.btnCont = undefined;
      this.lblexplain = undefined;
      this.imgvoldemort = undefined;
      pas["Vcl.Forms"].TForm.$final.call(this);
    };
    this.Reset = function () {
      pas.PAT_u.sHouse = "";
      pas.PAT_u.susern = "";
      pas.PAT_u.spass = "";
      pas.PAT_u.sDOB = "";
      pas.PAT_u.sstatus = "";
      pas.PAT_u.sbyear = "";
      pas.PAT_u.scpass = "";
      pas.PAT_u.frmMain.EdtLUsern.SetText("");
      pas.PAT_u.frmMain.EdtLPass.SetText("");
      pas.PAT_u.frmMain.edtUsern.SetText("");
      pas.PAT_u.frmMain.EdtPass.SetText("");
      pas.PAT_u.frmMain.edtCPass.SetText("");
      pas.PAT_u.frmMain.rgpRobot.SetIdx(-1);
      pas.PAT_u.frmMain.btnStartcaptcha.SetVisible(false);
      pas.PAT_u.frmMain.lblcaptcha.SetVisible(false);
      pas.PAT_u.frmMain.imgSort.FPicture.LoadFromFile("Sortinganimation1.png");
      pas.PAT_u.frmMain.rgpRobot.SetColor(16777215);
      pas.PAT_u.frmMain.DtpDob.SetDate(pas["System.SysUtils"].StrToDate("2005/11/14"));
    };
    this.FormActivate = function (Sender) {
      var i = 0;
      $mod.sEmptySquares = "123456789";
      this.tsIntro.SetTabVisible(false);
      this.tsCaptcha.SetTabVisible(false);
      this.pcCaptcha.SetActivePage(this.tsIntro);
      $mod.frmcaptcha.SetHeight(683);
      this.imgUser.FPicture.LoadFromFile(pas.PAT_u.sHouse + ".bmp");
      $mod.Arrimages[0] = this.img1;
      $mod.Arrimages[1] = this.img2;
      $mod.Arrimages[2] = this.img3;
      $mod.Arrimages[3] = this.img4;
      $mod.Arrimages[4] = this.img5;
      $mod.Arrimages[5] = this.img6;
      $mod.Arrimages[6] = this.img7;
      $mod.Arrimages[7] = this.img8;
      $mod.Arrimages[8] = this.img9;
      for (i = 1; i <= 9; i++) $mod.Arrimages[i - 1].SetPicture(null);
    };
    this.btnCaptchaClick = function (Sender) {
      this.pcCaptcha.SetActivePage(this.tsCaptcha);
      $mod.frmcaptcha.SetCaption("Captcha (Tic Tac Toe)");
    };
    this.btnContClick = function (Sender) {
      var tf = null;
      var i = 0;
      this.btnCont.SetVisible(false);
      if (this.btnCont.GetCaption() === "Retry") {
        for (i = 1; i <= 9; i++) {
          $mod.Arrimages[i - 1].SetEnabled(true);
          $mod.Arrimages[i - 1].SetPicture(null);
          $mod.sEmptySquares = "123456789";
        };
      };
      if (this.btnCont.GetCaption() === "Continue") {
        this.Close();
        pas.PAT_u.frmMain.PcMain.SetActivePage(pas.PAT_u.frmMain.tsLogin);
        pas["System.SysUtils"].AssignFile({get: function () {
            return tf;
          }, set: function (v) {
            tf = v;
          }},"Users.txt");
        if (!pas["System.SysUtils"].FileExists("Users.txt")) {
          pas["System.SysUtils"].Rewrite(tf);
          return;
        };
        if (pas["System.SysUtils"].FileExists("Users.txt")) {
          pas["System.SysUtils"].Append(tf);
          pas["System.SysUtils"].Writeln(tf,pas.PAT_u.susern + "," + pas.PAT_u.spass + "," + pas.PAT_u.sbyear + "," + pas.PAT_u.sstatus + "," + pas.PAT_u.sHouse);
          pas["System.SysUtils"].CloseFile(tf);
        };
        this.Reset();
      };
    };
    this.MakeMove = function (isquare) {
      pas.System.Delete({p: $mod, get: function () {
          return this.p.sEmptySquares;
        }, set: function (v) {
          this.p.sEmptySquares = v;
        }},isquare,1);
      pas.System.Insert("U",{p: $mod, get: function () {
          return this.p.sEmptySquares;
        }, set: function (v) {
          this.p.sEmptySquares = v;
        }},isquare);
      $mod.Arrimages[isquare - 1].FPicture.LoadFromFile(pas.PAT_u.sHouse + ".bmp");
      $mod.Arrimages[isquare - 1].SetEnabled(false);
    };
    this.VoldemortMove = function () {
      var i = 0;
      var iMove = 0;
      var iAmountOptions = 0;
      var sBoard = "";
      for (i = 1; i <= 9; i++) {
        if (($mod.sEmptySquares.charAt(i - 1) !== "V") && ($mod.sEmptySquares.charAt(i - 1) !== "U")) sBoard = sBoard + $mod.sEmptySquares.charAt(i - 1);
      };
      if (sBoard.length === 0) {
        $mod.sresult = "D";
      } else {
        iAmountOptions = sBoard.length;
        iMove = pas.System.Random(iAmountOptions) + 1;
        $mod.Arrimages[pas["System.SysUtils"].StrToInt(sBoard.charAt(iMove - 1)) - 1].FPicture.LoadFromFile("Voldemort.png");
        for (i = 1; i <= 9; i++) {
          if ($mod.sEmptySquares.charAt(i - 1) === sBoard.charAt(iMove - 1)) $mod.sEmptySquares = rtl.setCharAt($mod.sEmptySquares,i - 1,"V");
        };
        $mod.Arrimages[pas["System.SysUtils"].StrToInt(sBoard.charAt(iMove - 1)) - 1].SetEnabled(false);
      };
      pas["Vcl.Forms"].Application.ProcessMessages();
    };
    this.img1Click = async function (Sender) {
      this.MakeMove(1);
      if (this.sLookForWin() === "") this.VoldemortMove();
      this.sLookForWin();
      if (this.sLookForWin() !== "") (await this.Winmessage());
    };
    this.img2Click = async function (Sender) {
      this.MakeMove(2);
      if (this.sLookForWin() === "") this.VoldemortMove();
      this.sLookForWin();
      if (this.sLookForWin() !== "") (await this.Winmessage());
    };
    this.img3Click = async function (Sender) {
      this.MakeMove(3);
      if (this.sLookForWin() === "") this.VoldemortMove();
      this.sLookForWin();
      if (this.sLookForWin() !== "") (await this.Winmessage());
    };
    this.img4Click = async function (Sender) {
      this.MakeMove(4);
      if (this.sLookForWin() === "") this.VoldemortMove();
      this.sLookForWin();
      if (this.sLookForWin() !== "") (await this.Winmessage());
    };
    this.img5Click = async function (Sender) {
      this.MakeMove(5);
      if (this.sLookForWin() === "") this.VoldemortMove();
      this.sLookForWin();
      if (this.sLookForWin() !== "") (await this.Winmessage());
    };
    this.img6Click = async function (Sender) {
      this.MakeMove(6);
      if (this.sLookForWin() === "") this.VoldemortMove();
      this.sLookForWin();
      if (this.sLookForWin() !== "") (await this.Winmessage());
    };
    this.img7Click = async function (Sender) {
      this.MakeMove(7);
      if (this.sLookForWin() === "") this.VoldemortMove();
      this.sLookForWin();
      if (this.sLookForWin() !== "") (await this.Winmessage());
    };
    this.img8Click = async function (Sender) {
      this.MakeMove(8);
      if (this.sLookForWin() === "") this.VoldemortMove();
      this.sLookForWin();
      if (this.sLookForWin() !== "") (await this.Winmessage());
    };
    this.img9Click = async function (Sender) {
      this.MakeMove(9);
      if (this.sLookForWin() === "") this.VoldemortMove();
      this.sLookForWin();
      if (this.sLookForWin() !== "") (await this.Winmessage());
    };
    this.imgCaptchaMouseEnter = function (Sender) {
      pas["Vcl.Forms"].Application.ProcessMessages();
    };
    this.sLookForWin = function () {
      var Result = "";
      if (($mod.sEmptySquares.charAt(0) === $mod.sEmptySquares.charAt(1)) && ($mod.sEmptySquares.charAt(0) === $mod.sEmptySquares.charAt(2))) {
        if ($mod.sEmptySquares.charAt(0) === "V") Result = "VW";
        if ($mod.sEmptySquares.charAt(0) === "U") Result = "UW";
        return Result;
      };
      if (($mod.sEmptySquares.charAt(0) === $mod.sEmptySquares.charAt(3)) && ($mod.sEmptySquares.charAt(0) === $mod.sEmptySquares.charAt(6))) {
        if ($mod.sEmptySquares.charAt(0) === "V") Result = "VW";
        if ($mod.sEmptySquares.charAt(0) === "U") Result = "UW";
        return Result;
      };
      if (($mod.sEmptySquares.charAt(0) === $mod.sEmptySquares.charAt(4)) && ($mod.sEmptySquares.charAt(0) === $mod.sEmptySquares.charAt(8))) {
        if ($mod.sEmptySquares.charAt(0) === "V") Result = "VW";
        if ($mod.sEmptySquares.charAt(0) === "U") Result = "UW";
        return Result;
      };
      if (($mod.sEmptySquares.charAt(1) === $mod.sEmptySquares.charAt(4)) && ($mod.sEmptySquares.charAt(1) === $mod.sEmptySquares.charAt(7))) {
        if ($mod.sEmptySquares.charAt(1) === "V") Result = "VW";
        if ($mod.sEmptySquares.charAt(1) === "U") Result = "UW";
        return Result;
      };
      if (($mod.sEmptySquares.charAt(2) === $mod.sEmptySquares.charAt(5)) && ($mod.sEmptySquares.charAt(2) === $mod.sEmptySquares.charAt(8))) {
        if ($mod.sEmptySquares.charAt(2) === "V") Result = "VW";
        if ($mod.sEmptySquares.charAt(2) === "U") Result = "UW";
        return Result;
      };
      if (($mod.sEmptySquares.charAt(2) === $mod.sEmptySquares.charAt(4)) && ($mod.sEmptySquares.charAt(2) === $mod.sEmptySquares.charAt(6))) {
        if ($mod.sEmptySquares.charAt(2) === "V") Result = "VW";
        if ($mod.sEmptySquares.charAt(2) === "U") Result = "UW";
        return Result;
      };
      if (($mod.sEmptySquares.charAt(3) === $mod.sEmptySquares.charAt(4)) && ($mod.sEmptySquares.charAt(3) === $mod.sEmptySquares.charAt(5))) {
        if ($mod.sEmptySquares.charAt(3) === "V") Result = "VW";
        if ($mod.sEmptySquares.charAt(3) === "U") Result = "UW";
        return Result;
      };
      if (($mod.sEmptySquares.charAt(6) === $mod.sEmptySquares.charAt(7)) && ($mod.sEmptySquares.charAt(6) === $mod.sEmptySquares.charAt(8))) {
        if ($mod.sEmptySquares.charAt(6) === "V") Result = "VW";
        if ($mod.sEmptySquares.charAt(6) === "U") Result = "UW";
        return Result;
      };
      if (($mod.sEmptySquares.charCodeAt(0) in rtl.createSet(86,85)) && ($mod.sEmptySquares.charCodeAt(1) in rtl.createSet(86,85)) && ($mod.sEmptySquares.charCodeAt(2) in rtl.createSet(86,85)) && ($mod.sEmptySquares.charCodeAt(3) in rtl.createSet(86,85)) && ($mod.sEmptySquares.charCodeAt(4) in rtl.createSet(86,85)) && ($mod.sEmptySquares.charCodeAt(5) in rtl.createSet(86,85)) && ($mod.sEmptySquares.charCodeAt(6) in rtl.createSet(86,85)) && ($mod.sEmptySquares.charCodeAt(7) in rtl.createSet(86,85)) && ($mod.sEmptySquares.charCodeAt(8) in rtl.createSet(86,85))) {
        Result = "D";
        return Result;
      };
      Result = "";
      return Result;
      return Result;
    };
    this.Winmessage = async function () {
      var i = 0;
      if (this.sLookForWin() === "UW") {
        (await pas.PAT_u.frmMain.Errormessage("You win! You are a true wizard, click contintue to finish creating your account","You win!",65280));
        this.btnCont.SetCaption("Continue");
        this.btnCont.SetVisible(true);
        for (i = 1; i <= 9; i++) $mod.Arrimages[i - 1].SetEnabled(false);
        this.btnCont.Glyph.LoadFromFile("Continue.bmp");
        return;
      };
      if (this.sLookForWin() === "VW") {
        (await pas.PAT_u.frmMain.Errormessage("You Lost! Click retry to try again","You lost!",8388736));
        this.btnCont.SetCaption("Retry");
        this.btnCont.SetVisible(true);
        for (i = 1; i <= 9; i++) $mod.Arrimages[i - 1].SetEnabled(false);
        this.btnCont.Glyph.LoadFromFile("Retry.bmp");
        return;
      };
      if (this.sLookForWin() === "D") {
        (await pas.PAT_u.frmMain.Errormessage("Draw! Click retry to try again","You drew!",65535));
        this.btnCont.SetCaption("Retry");
        this.btnCont.SetVisible(true);
        for (i = 1; i <= 9; i++) $mod.Arrimages[i - 1].SetEnabled(false);
        this.btnCont.Glyph.LoadFromFile("Retry.bmp");
        return;
      };
      for (i = 1; i <= 9; i++) $mod.Arrimages[i - 1].SetEnabled(false);
    };
    this.FormClose = function (Sender, Action) {
      var i = 0;
      this.pcCaptcha.SetActivePage(this.tsIntro);
      for (i = 1; i <= 9; i++) {
        $mod.Arrimages[i - 1].SetEnabled(true);
        $mod.Arrimages[i - 1].SetPicture(null);
      };
      this.btnCont.SetVisible(false);
    };
  });
  this.frmcaptcha = null;
  this.Arrimages = rtl.arraySetLength(null,null,9);
  this.sEmptySquares = "";
  this.sresult = "";
},["PAT_u","Errormessage_u"]);
rtl.module("Loggedin_u",["System","System.SysUtils","System.Classes","Vcl.Graphics","Vcl.Controls","Vcl.Forms","Vcl.Dialogs","Vcl.ComCtrls","Vcl.StdCtrls","Vcl.ExtCtrls","Vcl.Buttons"],function () {
  "use strict";
  var $mod = this;
  rtl.createClass(this,"Tfrmloggedin",pas["Vcl.Forms"].TForm,function () {
    this.$init = function () {
      pas["Vcl.Forms"].TForm.$init.call(this);
      this.pccontinue = null;
      this.tsmail = null;
      this.imgmailbg = null;
      this.edtTitle = null;
      this.lbltitle = null;
      this.memMail = null;
      this.btnsendmail = null;
      this.btnback4 = null;
      this.lblmail = null;
    };
    this.$final = function () {
      this.pccontinue = undefined;
      this.tsmail = undefined;
      this.imgmailbg = undefined;
      this.edtTitle = undefined;
      this.lbltitle = undefined;
      this.memMail = undefined;
      this.btnsendmail = undefined;
      this.btnback4 = undefined;
      this.lblmail = undefined;
      pas["Vcl.Forms"].TForm.$final.call(this);
    };
    this.btnsendmailClick = async function (Sender) {
      var i = 0;
      var iselected = 0;
      var slyn = "";
      var sTitle = "";
      var tf = null;
      iselected = (await pas["Vcl.Dialogs"].MessageDlg("Are you sure you want to send this mail?",pas["Vcl.Dialogs"].TMsgDlgType.mtConfirmation,rtl.createSet(pas["Vcl.Dialogs"].TMsgDlgBtn.mbYes,pas["Vcl.Dialogs"].TMsgDlgBtn.mbNo),0));
      if (iselected === 6) {
        sTitle = this.edtTitle.GetText();
        if (sTitle.length === 0) {
          this.edtTitle.SetColor(255);
          (await pas.PAT_u.frmMain.Errormessage("Your mail needs a title","Title required",255));
          return;
        };
        pas["System.SysUtils"].AssignFile({get: function () {
            return tf;
          }, set: function (v) {
            tf = v;
          }},"Mail.txt");
        if (!pas["System.SysUtils"].FileExists("Mail.txt")) {
          pas["System.SysUtils"].Rewrite(tf);
          return;
        };
        if (pas["System.SysUtils"].FileExists("Mail.txt")) {
          pas["System.SysUtils"].Append(tf);
          pas["System.SysUtils"].Writeln(tf,"User: " + pas.PAT_u.sLoggedUser);
          pas["System.SysUtils"].Writeln(tf,"Title: " + sTitle);
          for (var $l = 0, $end = this.memMail.Lines.GetCount() - 1; $l <= $end; $l++) {
            i = $l;
            slyn = this.memMail.Lines.GetLine(i);
            pas["System.SysUtils"].Writeln(tf,slyn);
          };
          pas["System.SysUtils"].Writeln(tf,"End*");
        };
        pas["System.SysUtils"].CloseFile(tf);
        (await pas.PAT_u.frmMain.Errormessage("Your mail has been sent successfully!","Mail sent",32768));
        this.memMail.Lines.Clear();
        this.edtTitle.SetText("");
      };
    };
    this.btnback4Click = function (Sender) {
      this.Close();
    };
    this.FormClose = function (Sender, Action) {
      this.memMail.Lines.Clear();
      this.edtTitle.Clear();
    };
  });
  this.frmloggedin = null;
},["PAT_u","Captcha_u","Errormessage_u"]);
rtl.module("PAT_u",["System","System.SysUtils","System.Classes","Vcl.Graphics","Vcl.Controls","Vcl.Forms","Vcl.Dialogs","Vcl.StdCtrls","Vcl.Buttons","Vcl.ExtCtrls","Vcl.ComCtrls","Vcl.MPlayer","Loggedin_u"],function () {
  "use strict";
  var $mod = this;
  rtl.createClass(this,"TfrmMain",pas["Vcl.Forms"].TForm,function () {
    this.$init = function () {
      pas["Vcl.Forms"].TForm.$init.call(this);
      this.tmrMusic = null;
      this.PcMain = null;
      this.tsWelcome = null;
      this.imgWelcome = null;
      this.lblwc = null;
      this.imgmute1 = null;
      this.bitbtnLogin = null;
      this.bitbtnSignUp = null;
      this.mpbackground1 = null;
      this.tsSignup = null;
      this.imgSignup = null;
      this.lblusern = null;
      this.lblpass = null;
      this.lblcpass = null;
      this.Imgmute2 = null;
      this.imgwarning = null;
      this.lblDOB = null;
      this.lblSignupWc = null;
      this.edtUsern = null;
      this.EdtPass = null;
      this.edtCPass = null;
      this.rgpRobot = null;
      this.btnSignup = null;
      this.btnBack1 = null;
      this.btnShowpass = null;
      this.btnshowcpass = null;
      this.DtpDob = null;
      this.tsSorting = null;
      this.imgSorting = null;
      this.imgSort = null;
      this.lblcaptcha = null;
      this.btnStartcaptcha = null;
      this.tsLogin = null;
      this.imgLogin = null;
      this.lblLWc = null;
      this.lblLusern = null;
      this.lblLpass = null;
      this.imgmute3 = null;
      this.EdtLUsern = null;
      this.EdtLPass = null;
      this.btnLogin = null;
      this.btnback2 = null;
      this.tsLoggedIn = null;
      this.imgloggedinbg = null;
      this.lbluserwc = null;
      this.lbluser = null;
      this.btnsendmail = null;
      this.btnlogout = null;
      this.btnlshowpass = null;
      this.tsAdmin = null;
      this.imgadminbg = null;
      this.btnviewmail = null;
      this.tsMail = null;
      this.pnlViewmail = null;
      this.redMail = null;
      this.btnNextmail = null;
      this.btnlogout1 = null;
      this.btnback3 = null;
      this.imgmute5 = null;
      this.imgmute4 = null;
      this.imgmute6 = null;
      this.btnslyth = null;
      this.btnGryf = null;
      this.btnhuffle = null;
      this.btnRavenclaw = null;
      this.redhouses = null;
    };
    this.$final = function () {
      this.tmrMusic = undefined;
      this.PcMain = undefined;
      this.tsWelcome = undefined;
      this.imgWelcome = undefined;
      this.lblwc = undefined;
      this.imgmute1 = undefined;
      this.bitbtnLogin = undefined;
      this.bitbtnSignUp = undefined;
      this.mpbackground1 = undefined;
      this.tsSignup = undefined;
      this.imgSignup = undefined;
      this.lblusern = undefined;
      this.lblpass = undefined;
      this.lblcpass = undefined;
      this.Imgmute2 = undefined;
      this.imgwarning = undefined;
      this.lblDOB = undefined;
      this.lblSignupWc = undefined;
      this.edtUsern = undefined;
      this.EdtPass = undefined;
      this.edtCPass = undefined;
      this.rgpRobot = undefined;
      this.btnSignup = undefined;
      this.btnBack1 = undefined;
      this.btnShowpass = undefined;
      this.btnshowcpass = undefined;
      this.DtpDob = undefined;
      this.tsSorting = undefined;
      this.imgSorting = undefined;
      this.imgSort = undefined;
      this.lblcaptcha = undefined;
      this.btnStartcaptcha = undefined;
      this.tsLogin = undefined;
      this.imgLogin = undefined;
      this.lblLWc = undefined;
      this.lblLusern = undefined;
      this.lblLpass = undefined;
      this.imgmute3 = undefined;
      this.EdtLUsern = undefined;
      this.EdtLPass = undefined;
      this.btnLogin = undefined;
      this.btnback2 = undefined;
      this.tsLoggedIn = undefined;
      this.imgloggedinbg = undefined;
      this.lbluserwc = undefined;
      this.lbluser = undefined;
      this.btnsendmail = undefined;
      this.btnlogout = undefined;
      this.btnlshowpass = undefined;
      this.tsAdmin = undefined;
      this.imgadminbg = undefined;
      this.btnviewmail = undefined;
      this.tsMail = undefined;
      this.pnlViewmail = undefined;
      this.redMail = undefined;
      this.btnNextmail = undefined;
      this.btnlogout1 = undefined;
      this.btnback3 = undefined;
      this.imgmute5 = undefined;
      this.imgmute4 = undefined;
      this.imgmute6 = undefined;
      this.btnslyth = undefined;
      this.btnGryf = undefined;
      this.btnhuffle = undefined;
      this.btnRavenclaw = undefined;
      this.redhouses = undefined;
      pas["Vcl.Forms"].TForm.$final.call(this);
    };
    this.Checkpassword = function (Edit) {
      var spass = "";
      var ccurrent = "\x00";
      var i = 0;
      spass = Edit.GetText();
      for (var $l = 1, $end = spass.length; $l <= $end; $l++) {
        i = $l;
        ccurrent = spass.charAt(i - 1);
        if (!(ccurrent.charCodeAt() in rtl.createSet(null,97,122,null,65,90,null,48,57,95,45,46,64,126,33,35,37,94,38,42,61,47,46))) {
          Edit.SetShowHint(true);
          Edit.SetHint("'" + ccurrent + "' is not allowed");
          pas.System.Delete({get: function () {
              return spass;
            }, set: function (v) {
              spass = v;
            }},i,1);
          Edit.SetText(spass);
          Edit.SetSelStart(i - 1);
          Edit.SetColor(255);
          return;
        } else {
          Edit.SetColor(16777215);
        };
      };
    };
    this.Errormessage = async function (serror, sTitle, Color) {
      pas["System.SysUtils"].Beep();
      pas.Errormessage_u.frmErrormessage.SetColor(Color);
      pas.Errormessage_u.frmErrormessage.lblError.SetCaption(serror);
      pas.Errormessage_u.frmErrormessage.SetCaption(sTitle);
      (await pas.Errormessage_u.frmErrormessage.ShowModal());
      pas["Vcl.Forms"].Application.ProcessMessages();
    };
    this.rgpRobotClick = function (Sender) {
      var iselected = 0;
      iselected = this.rgpRobot.GetIdx();
      var $tmp = iselected;
      if ($tmp === 0) {
        this.rgpRobot.SetColor(255);
      } else if ($tmp === 1) {
        this.rgpRobot.SetColor(65280);
      };
    };
    this.FormActivate = function (Sender) {
      var syear = "";
      var ipos = 0;
      pas["System.SysUtils"].Randomize();
      syear = pas["System.SysUtils"].DateToStr(pas["System.SysUtils"].Date());
      ipos = pas.System.Pos("/",syear);
      $mod.iyear = pas["System.SysUtils"].StrToInt(pas.System.Copy(syear,1,ipos - 1));
      $mod.frmMain.Constraints.MaxHeight = $mod.frmMain.GetHeight();
      $mod.frmMain.Constraints.MaxWidth = $mod.frmMain.GetWidth();
      $mod.frmMain.Constraints.MinHeight = $mod.frmMain.GetHeight();
      $mod.frmMain.Constraints.MinWidth = $mod.frmMain.GetWidth();
      this.mpbackground1.Play();
      $mod.bsound = true;
      pas.Loggedin_u.frmloggedin.tsmail.SetTabVisible(false);
      this.tsWelcome.SetTabVisible(false);
      this.tsSignup.SetTabVisible(false);
      this.tsLoggedIn.SetTabVisible(false);
      this.tsSorting.SetTabVisible(false);
      this.tsLogin.SetTabVisible(false);
      this.tsSorting.SetTabVisible(false);
      this.tsAdmin.SetTabVisible(false);
      this.tsMail.SetTabVisible(false);
      this.PcMain.SetActivePage(this.tsWelcome);
    };
    this.bitbtnSignUpClick = function (Sender) {
      this.Checksound(false);
      this.PcMain.SetActivePage(this.tsSignup);
    };
    this.imgmute1Click = function (Sender) {
      this.Checksound(true);
    };
    this.Imgmute2Click = function (Sender) {
      this.Checksound(true);
    };
    this.Imgmute3Click = function (Sender) {
      this.Checksound(true);
    };
    this.btnBack1Click = function (Sender) {
      this.Checksound(false);
      pas.Captcha_u.frmcaptcha.Reset();
      this.PcMain.SetActivePage(this.tsWelcome);
    };
    this.btnSignupClick = async function (Sender) {
      var i = 0;
      var k = 0;
      var iwin = 0;
      var iloopamount = 0;
      var ssavedusern = "";
      var ssavedpass = "";
      var slyn = "";
      var iPos = 0;
      var splekhouer = "";
      var tf = null;
      $mod.spass = "";
      $mod.susern = "";
      $mod.sDOB = "";
      if (this.edtUsern.GetText().length === 0) {
        this.edtUsern.SetColor(255);
        (await this.Errormessage("Please enter your Username","No Username",255));
        this.edtUsern.SetColor(16777215);
        return;
      };
      if (this.EdtPass.GetText().length === 0) {
        this.EdtPass.SetColor(255);
        (await this.Errormessage("Please enter your Password","No Password",255));
        this.EdtPass.SetColor(16777215);
        return;
      };
      if (this.EdtPass.GetText().length < 6) {
        this.EdtPass.SetColor(255);
        (await this.Errormessage("Your Password needs to be at least 6 characters long","Password too short",255));
        this.EdtPass.SetColor(16777215);
        return;
      };
      if (this.edtCPass.GetText().length === 0) {
        this.edtCPass.SetColor(255);
        (await this.Errormessage("Enter your Password again","Confirm Password",255));
        this.edtCPass.SetColor(16777215);
        return;
      };
      if (this.edtCPass.GetText().length < 6) {
        this.edtCPass.SetColor(255);
        (await this.Errormessage("Your Password needs to be at least 6 characters long","Password too short",255));
        this.edtCPass.SetColor(16777215);
        return;
      };
      if (this.rgpRobot.GetIdx() === -1) {
        this.rgpRobot.SetColor(255);
        (await this.Errormessage("Confirm whether or not you're a muggle","Muggle confirmation",255));
        this.rgpRobot.SetColor(16777215);
        return;
      };
      if (this.EdtPass.GetText() !== this.edtCPass.GetText()) {
        this.edtCPass.SetColor(255);
        this.EdtPass.SetColor(255);
        (await this.Errormessage("Your passwords do not match","Passwords aren't matching",255));
        this.EdtPass.SetColor(16777215);
        this.edtCPass.SetColor(16777215);
        return;
      };
      if (this.rgpRobot.GetIdx() === 0) {
        (await this.Errormessage("You need to be a wizard to register for hogwarts","Invalid choice",255));
        return;
      };
      $mod.susern = this.edtUsern.GetText();
      splekhouer = this.EdtPass.GetText();
      for (var $l = splekhouer.length; $l >= 1; $l--) {
        i = $l;
        $mod.spass = $mod.spass + String.fromCharCode(splekhouer.charCodeAt(i - 1) + 1);
      };
      $mod.scpass = this.edtCPass.GetText();
      $mod.sstatus = "Learner";
      $mod.sDOB = pas["System.SysUtils"].DateToStr(this.DtpDob.GetDate());
      iPos = pas.System.Pos("/",$mod.sDOB);
      $mod.sbyear = pas.System.Copy($mod.sDOB,1,iPos - 1);
      $mod.iAge = $mod.iyear - pas["System.SysUtils"].StrToInt($mod.sbyear);
      if ($mod.iAge < 1) {
        this.DtpDob.SetColor(255);
        (await this.Errormessage("Please enter a valid birth year","Invalid birth year",255));
        this.DtpDob.SetColor(16777215);
        return;
      };
      if ($mod.iAge < 11) {
        this.DtpDob.SetColor(255);
        (await this.Errormessage("You are too young to register for Hogwarts, you must be at least 11","Too Young",255));
        this.DtpDob.SetColor(16777215);
        return;
      };
      if ($mod.iAge > 18) {
        this.DtpDob.SetColor(255);
        (await this.Errormessage("You are too old to register for Hogwarts, you must be younger than 18","Too Old",255));
        this.DtpDob.SetColor(16777215);
        return;
      };
      pas["System.SysUtils"].AssignFile({get: function () {
          return tf;
        }, set: function (v) {
          tf = v;
        }},"Users.txt");
      pas["System.SysUtils"].Reset(tf);
      while (!pas["System.SysUtils"].Eof(tf)) {
        pas["System.SysUtils"].Readln(tf,{get: function () {
            return slyn;
          }, set: function (v) {
            slyn = v;
          }});
        iPos = pas.System.Pos(",",slyn);
        ssavedusern = pas.System.Copy(slyn,1,iPos - 1);
        pas.System.Delete({get: function () {
            return slyn;
          }, set: function (v) {
            slyn = v;
          }},1,iPos);
        iPos = pas.System.Pos(",",slyn);
        pas.System.Delete({get: function () {
            return slyn;
          }, set: function (v) {
            slyn = v;
          }},1,iPos);
        ssavedpass = slyn;
        if (pas["System.SysUtils"].UpperCase($mod.susern) === pas["System.SysUtils"].UpperCase(ssavedusern)) {
          this.edtUsern.SetColor(255);
          (await this.Errormessage("This username already exists, please enter a new name","Account already exists",255));
          this.edtUsern.SetColor(16777215);
          pas["System.SysUtils"].CloseFile(tf);
          return;
        };
      };
      pas["System.SysUtils"].CloseFile(tf);
      this.PcMain.SetActivePage(this.tsSorting);
      iwin = pas.System.Random(4) + 1;
      iloopamount = pas.System.Random(3) + 5;
      for (var $l1 = 1, $end = iloopamount; $l1 <= $end; $l1++) {
        k = $l1;
        for (i = 1; i <= 4; i++) {
          pas["Vcl.Forms"].Application.ProcessMessages();
          (await pas["System.SysUtils"].Sleep(250));
          this.imgSort.FPicture.LoadFromFile("Sorting animation\\frame" + pas["System.SysUtils"].IntToStr(i) + ".png");
        };
      };
      for (var $l2 = 1, $end1 = iwin; $l2 <= $end1; $l2++) {
        i = $l2;
        pas["Vcl.Forms"].Application.ProcessMessages();
        (await pas["System.SysUtils"].Sleep(250 + (i * 60)));
        this.imgSort.FPicture.LoadFromFile("Sorting animation\\Frame" + pas["System.SysUtils"].IntToStr(i) + ".png");
      };
      for (i = 1; i <= 3; i++) {
        pas["Vcl.Forms"].Application.ProcessMessages();
        this.imgSort.FPicture.LoadFromFile("Sorting animation\\" + pas["System.SysUtils"].IntToStr(iwin) + "winframe1.png");
        (await pas["System.SysUtils"].Sleep(300));
        pas["Vcl.Forms"].Application.ProcessMessages();
        this.imgSort.FPicture.LoadFromFile("Sorting animation\\Frame" + pas["System.SysUtils"].IntToStr(iwin) + ".png");
        (await pas["System.SysUtils"].Sleep(300));
      };
      this.imgSort.FPicture.LoadFromFile("Sorting animation\\" + pas["System.SysUtils"].IntToStr(iwin) + "winframe2.png");
      (await pas["System.SysUtils"].Sleep(250));
      var $tmp = iwin;
      if ($tmp === 1) {
        $mod.cHousecl = 65535;
        $mod.sHouse = "Hufflepuff";
      } else if ($tmp === 2) {
        $mod.cHousecl = 16711680;
        $mod.sHouse = "Ravenclaw";
      } else if ($tmp === 3) {
        $mod.cHousecl = 32768;
        $mod.sHouse = "Slytherin";
      } else if ($tmp === 4) {
        $mod.cHousecl = 255;
        $mod.sHouse = "Gryffindor";
      };
      this.btnStartcaptcha.SetCaption("Welcome to " + $mod.sHouse);
      this.btnStartcaptcha.Glyph.LoadFromFile($mod.sHouse + ".bmp");
      this.lblcaptcha.SetVisible(true);
      this.btnStartcaptcha.SetVisible(true);
    };
    this.edtUsernChange = function (Sender) {
      var susern = "";
      var i = 0;
      susern = this.edtUsern.GetText();
      for (var $l = 1, $end = susern.length; $l <= $end; $l++) {
        i = $l;
        if (!(susern.charCodeAt(i - 1) in rtl.createSet(null,97,122,null,65,90,null,48,57,95,45))) {
          this.edtUsern.SetShowHint(true);
          this.edtUsern.SetHint("'" + susern.charAt(i - 1) + "' is not allowed");
          pas.System.Delete({get: function () {
              return susern;
            }, set: function (v) {
              susern = v;
            }},i,1);
          this.edtUsern.SetText(susern);
          this.edtUsern.SetSelStart(i - 1);
          this.edtUsern.SetColor(255);
          this.edtUsern.SetCursor(pas["Vcl.Controls"].TCursor.crHelp);
          return;
        } else {
          this.edtUsern.SetColor(16777215);
          this.edtUsern.SetCursor(pas["Vcl.Controls"].TCursor.crDefault);
        };
      };
    };
    this.edtUsernExit = function (Sender) {
      this.edtUsern.SetShowHint(false);
      this.edtUsern.SetCursor(pas["Vcl.Controls"].TCursor.crDefault);
      this.edtUsern.SetColor(16777215);
    };
    this.Checksound = function (bMute) {
      if (bMute === true) {
        var $tmp = $mod.bsound;
        if ($tmp === true) {
          this.imgmute1.FPicture.LoadFromFile("Unmute.jpg");
          this.Imgmute2.FPicture.LoadFromFile("unmute.jpg");
          this.imgmute3.FPicture.LoadFromFile("unmute.jpg");
          this.imgmute4.FPicture.LoadFromFile("unmute.jpg");
          this.imgmute5.FPicture.LoadFromFile("unmute.jpg");
          this.imgmute6.FPicture.LoadFromFile("unmute.jpg");
          this.mpbackground1.Pause();
          $mod.bsound = false;
          this.tmrMusic.Enabled = false;
          pas["Vcl.Forms"].Application.ProcessMessages();
        } else if ($tmp === false) {
          this.imgmute1.FPicture.LoadFromFile("Mute.jpg");
          this.Imgmute2.FPicture.LoadFromFile("Mute.jpg");
          this.imgmute3.FPicture.LoadFromFile("mute.jpg");
          this.imgmute4.FPicture.LoadFromFile("mute.jpg");
          this.imgmute5.FPicture.LoadFromFile("mute.jpg");
          this.imgmute6.FPicture.LoadFromFile("mute.jpg");
          this.mpbackground1.Pause();
          $mod.bsound = true;
          this.tmrMusic.Enabled = true;
          pas["Vcl.Forms"].Application.ProcessMessages();
        };
      };
    };
    this.btnShowpassMouseDown = function (Sender, Button, Shift, X, Y) {
      this.btnShowpass.Glyph.LoadFromFile("Hide.bmp");
      this.EdtPass.SetPasswordChar("\x00");
      this.EdtPass.SetFocus();
      this.EdtPass.SetSelStart(this.EdtPass.GetText().length);
    };
    this.btnShowpassMouseUp = function (Sender, Button, Shift, X, Y) {
      this.btnShowpass.Glyph.LoadFromFile("show.bmp");
      this.EdtPass.SetPasswordChar("*");
      this.EdtPass.SetFocus();
      this.EdtPass.SetSelStart(this.EdtPass.GetText().length);
    };
    this.btnshowcpassMouseDown = function (Sender, Button, Shift, X, Y) {
      this.btnshowcpass.Glyph.LoadFromFile("Hide.bmp");
      this.edtCPass.SetPasswordChar("\x00");
      this.edtCPass.SetFocus();
      this.edtCPass.SetSelStart(this.edtCPass.GetText().length);
    };
    this.btnshowcpassMouseUp = function (Sender, Button, Shift, X, Y) {
      this.btnshowcpass.Glyph.LoadFromFile("show.bmp");
      this.edtCPass.SetPasswordChar("*");
      this.edtCPass.SetFocus();
      this.edtCPass.SetSelStart(this.edtCPass.GetText().length);
    };
    this.btnlogoutClick = function (Sender) {
      $mod.sLoggedUser = "";
      this.EdtLUsern.SetText("");
      this.EdtLPass.SetText("");
      this.PcMain.SetActivePage(this.tsWelcome);
    };
    this.btnShowpassMouseLeave = function (Sender) {
      this.btnShowpass.Glyph.LoadFromFile("show.bmp");
      this.EdtPass.SetPasswordChar("*");
      this.EdtPass.SetFocus();
      this.EdtPass.SetSelStart(this.EdtPass.GetText().length);
    };
    this.btnshowcpassMouseLeave = function (Sender) {
      this.btnshowcpass.Glyph.LoadFromFile("show.bmp");
      this.edtCPass.SetPasswordChar("*");
      this.edtCPass.SetFocus();
      this.edtCPass.SetSelStart(this.edtCPass.GetText().length);
    };
    this.EdtPassChange = function (Sender) {
      this.Checkpassword(this.EdtPass);
      if (this.EdtPass.GetText() !== this.edtCPass.GetText()) {
        this.imgwarning.SetVisible(true);
        this.EdtPass.SetShowHint(true);
      } else {
        this.imgwarning.SetVisible(false);
      };
    };
    this.edtCPassChange = function (Sender) {
      this.Checkpassword(this.edtCPass);
      if (this.EdtPass.GetText() !== this.edtCPass.GetText()) {
        this.imgwarning.SetVisible(true);
        this.edtCPass.SetShowHint(true);
      } else {
        this.imgwarning.SetVisible(false);
      };
    };
    this.btnStartcaptchaClick = async function (Sender) {
      (await pas.Captcha_u.frmcaptcha.ShowModal());
    };
    this.bitbtnLoginClick = function (Sender) {
      this.PcMain.SetActivePage(this.tsLogin);
    };
    this.btnLoginClick = async function (Sender) {
      var tf = null;
      var susern = "";
      var spass = "";
      var slyn = "";
      var splekhouer = "";
      var sstoredusern = "";
      var sstoredpass = "";
      var sstoredyear = "";
      var sstoredstatus = "";
      var sstoredhouse = "";
      var iPos = 0;
      var i = 0;
      var busern = false;
      busern = false;
      susern = this.EdtLUsern.GetText();
      spass = this.EdtLPass.GetText();
      pas["System.SysUtils"].AssignFile({get: function () {
          return tf;
        }, set: function (v) {
          tf = v;
        }},"Users.txt");
      pas["System.SysUtils"].Reset(tf);
      while (!pas["System.SysUtils"].Eof(tf)) {
        sstoredpass = "";
        pas["System.SysUtils"].Readln(tf,{get: function () {
            return slyn;
          }, set: function (v) {
            slyn = v;
          }});
        iPos = pas.System.Pos(",",slyn);
        sstoredusern = pas.System.Copy(slyn,1,iPos - 1);
        pas.System.Delete({get: function () {
            return slyn;
          }, set: function (v) {
            slyn = v;
          }},1,iPos);
        iPos = pas.System.Pos(",",slyn);
        splekhouer = pas.System.Copy(slyn,1,iPos - 1);
        pas.System.Delete({get: function () {
            return slyn;
          }, set: function (v) {
            slyn = v;
          }},1,iPos);
        for (var $l = splekhouer.length; $l >= 1; $l--) {
          i = $l;
          sstoredpass = sstoredpass + String.fromCharCode(splekhouer.charCodeAt(i - 1) - 1);
        };
        iPos = pas.System.Pos(",",slyn);
        sstoredyear = pas.System.Copy(slyn,1,iPos - 1);
        pas.System.Delete({get: function () {
            return slyn;
          }, set: function (v) {
            slyn = v;
          }},1,iPos);
        iPos = pas.System.Pos(",",slyn);
        sstoredstatus = pas.System.Copy(slyn,1,iPos - 1);
        pas.System.Delete({get: function () {
            return slyn;
          }, set: function (v) {
            slyn = v;
          }},1,iPos);
        sstoredhouse = slyn;
        if (pas["System.SysUtils"].UpperCase(susern) === pas["System.SysUtils"].UpperCase(sstoredusern)) {
          busern = true;
          if (spass === sstoredpass) {
            if (sstoredstatus === "Learner") {
              (await this.Errormessage("Logged in","You have successfully logged in!",65280));
              pas["System.SysUtils"].CloseFile(tf);
              this.PcMain.SetActivePage(this.tsLoggedIn);
              if (sstoredhouse === "Hufflepuff") {
                this.lbluserwc.Font.SetColor(3329434);
                $mod.cHousecl = 42495;
              };
              if (sstoredhouse === "Ravenclaw") {
                this.lbluserwc.Font.SetColor(15453831);
                $mod.cHousecl = 16711680;
              };
              if (sstoredhouse === "Slytherin") {
                this.lbluserwc.Font.SetColor(3329330);
                $mod.cHousecl = 32768;
              };
              if (sstoredhouse === "Gryffindor") {
                this.lbluserwc.Font.SetColor(42495);
                $mod.cHousecl = 255;
              };
              $mod.sLoggedUser = sstoredusern;
              this.imgloggedinbg.FPicture.LoadFromFile(sstoredhouse + "wc.jpg");
              this.lbluser.Font.SetColor($mod.cHousecl);
              this.lbluser.SetCaption($mod.sLoggedUser + "!");
              return;
            };
            if (sstoredstatus === "Owner") {
              this.PcMain.SetActivePage(this.tsAdmin);
              pas["System.SysUtils"].CloseFile(tf);
              return;
            };
          };
        };
      };
      pas["System.SysUtils"].CloseFile(tf);
      if (busern === true) {
        (await this.Errormessage("Incorrect Password","You must not tell lies",255));
        this.EdtLPass.SetColor(16777215);
      };
      if (busern === false) {
        this.EdtLUsern.SetColor(255);
        (await this.Errormessage("This username does not exist","Username not found",255));
        this.EdtLUsern.SetColor(16777215);
      };
    };
    this.EdtLUsernChange = function (Sender) {
      var susern = "";
      var i = 0;
      susern = this.EdtLUsern.GetText();
      for (var $l = 1, $end = susern.length; $l <= $end; $l++) {
        i = $l;
        if (!(susern.charCodeAt(i - 1) in rtl.createSet(null,97,122,null,65,90,null,48,57,95,45))) {
          this.EdtLUsern.SetShowHint(true);
          this.EdtLUsern.SetHint("'" + susern.charAt(i - 1) + "' is not allowed");
          pas.System.Delete({get: function () {
              return susern;
            }, set: function (v) {
              susern = v;
            }},i,1);
          this.EdtLUsern.SetText(susern);
          this.EdtLUsern.SetSelStart(i - 1);
          this.EdtLUsern.SetColor(255);
          return;
        } else {
          this.EdtLUsern.SetColor(16777215);
        };
      };
    };
    this.EdtLPassChange = function (Sender) {
      this.Checkpassword(this.EdtLPass);
    };
    this.EdtPassExit = function (Sender) {
      this.EdtPass.SetColor(16777215);
    };
    this.edtCPassExit = function (Sender) {
      this.edtCPass.SetColor(16777215);
    };
    this.btnback2Click = function (Sender) {
      this.Checksound(false);
      pas.Captcha_u.frmcaptcha.Reset();
      this.PcMain.SetActivePage(this.tsWelcome);
    };
    this.EdtLUsernExit = function (Sender) {
      this.EdtLUsern.SetColor(16777215);
    };
    this.EdtLPassExit = function (Sender) {
      this.EdtLPass.SetColor(16777215);
    };
    this.btnlshowpassMouseUp = function (Sender, Button, Shift, X, Y) {
      this.btnlshowpass.Glyph.LoadFromFile("show.bmp");
      this.EdtLPass.SetPasswordChar("*");
      this.EdtLPass.SetFocus();
      this.EdtLPass.SetSelStart(this.EdtPass.GetText().length);
    };
    this.btnlshowpassMouseDown = function (Sender, Button, Shift, X, Y) {
      this.btnlshowpass.Glyph.LoadFromFile("hide.bmp");
      this.EdtLPass.SetPasswordChar("\x00");
      this.EdtLPass.SetFocus();
      this.EdtLPass.SetSelStart(this.EdtLPass.GetText().length);
    };
    this.btnlshowpassMouseLeave = function (Sender) {
      this.btnlshowpass.Glyph.LoadFromFile("show.bmp");
      this.EdtLPass.SetPasswordChar("*");
      this.EdtLPass.SetFocus();
      this.EdtLPass.SetSelStart(this.EdtLPass.GetText().length);
    };
    this.btnsendmailClick = async function (Sender) {
      pas.Loggedin_u.frmloggedin.pccontinue.SetActivePage(pas.Loggedin_u.frmloggedin.tsmail);
      (await pas.Loggedin_u.frmloggedin.ShowModal());
    };
    this.btnviewmailClick = function (Sender) {
      var tf1 = null;
      var tf2 = null;
      var slyn = "";
      var stitle = "";
      var sFrom = "";
      this.redMail.Lines.Clear();
      this.redhouses.Lines.Clear();
      this.PcMain.SetActivePage(this.tsMail);
      pas["System.SysUtils"].AssignFile({get: function () {
          return tf1;
        }, set: function (v) {
          tf1 = v;
        }},"Mail.txt");
      pas["System.SysUtils"].Reset(tf1);
      pas["System.SysUtils"].Readln(tf1,{get: function () {
          return sFrom;
        }, set: function (v) {
          sFrom = v;
        }});
      if (sFrom === "") {
        this.redMail.SelAttributes.SetColor(16711935);
        this.redMail.SelAttributes.SetStyle(rtl.createSet(pas["Vcl.Graphics"].TFontStyle.fsBold));
        this.redMail.SelAttributes.SetSize(15);
        this.redMail.Lines.Add("No more mail left!");
        pas["System.SysUtils"].CloseFile(tf1);
        return;
      };
      pas["System.SysUtils"].Readln(tf1,{get: function () {
          return stitle;
        }, set: function (v) {
          stitle = v;
        }});
      pas.System.Delete({get: function () {
          return sFrom;
        }, set: function (v) {
          sFrom = v;
        }},1,5);
      pas.System.Delete({get: function () {
          return stitle;
        }, set: function (v) {
          stitle = v;
        }},1,7);
      this.redMail.SelAttributes.SetColor(255);
      this.redMail.Lines.Add("From: " + sFrom);
      this.redMail.SelAttributes.SetStyle(rtl.createSet(pas["Vcl.Graphics"].TFontStyle.fsBold));
      this.redMail.Lines.Add(stitle);
      while (slyn !== "End*") {
        pas["System.SysUtils"].Readln(tf1,{get: function () {
            return slyn;
          }, set: function (v) {
            slyn = v;
          }});
        this.redMail.Lines.Add(slyn);
      };
      pas["System.SysUtils"].AssignFile({get: function () {
          return tf2;
        }, set: function (v) {
          tf2 = v;
        }},"Temp.txt");
      pas["System.SysUtils"].Rewrite(tf2);
      while (!pas["System.SysUtils"].Eof(tf1)) {
        pas["System.SysUtils"].Readln(tf1,{get: function () {
            return slyn;
          }, set: function (v) {
            slyn = v;
          }});
        pas["System.SysUtils"].Writeln(tf2,slyn);
      };
      pas["System.SysUtils"].Rewrite(tf1);
      pas["System.SysUtils"].Reset(tf2);
      while (!pas["System.SysUtils"].Eof(tf2)) {
        pas["System.SysUtils"].Readln(tf2,{get: function () {
            return slyn;
          }, set: function (v) {
            slyn = v;
          }});
        pas["System.SysUtils"].Writeln(tf1,slyn);
      };
      pas["System.SysUtils"].CloseFile(tf1);
      pas["System.SysUtils"].CloseFile(tf2);
    };
    this.btnNextmailClick = async function (Sender) {
      var tf1 = null;
      var tf2 = null;
      var slyn = "";
      var stitle = "";
      var sFrom = "";
      var iselected = 0;
      iselected = (await pas["Vcl.Dialogs"].MessageDlg("Are you sure you want to go to the next mail?",pas["Vcl.Dialogs"].TMsgDlgType.mtConfirmation,rtl.createSet(pas["Vcl.Dialogs"].TMsgDlgBtn.mbYes,pas["Vcl.Dialogs"].TMsgDlgBtn.mbNo),0));
      if (iselected === 6) {
        this.redMail.Lines.Clear();
        pas["System.SysUtils"].AssignFile({get: function () {
            return tf1;
          }, set: function (v) {
            tf1 = v;
          }},"Mail.txt");
        pas["System.SysUtils"].Reset(tf1);
        pas["System.SysUtils"].Readln(tf1,{get: function () {
            return sFrom;
          }, set: function (v) {
            sFrom = v;
          }});
        if (sFrom === "") {
          this.redMail.SelAttributes.SetColor(16711935);
          this.redMail.SelAttributes.SetStyle(rtl.createSet(pas["Vcl.Graphics"].TFontStyle.fsBold));
          this.redMail.SelAttributes.SetSize(15);
          this.redMail.Lines.Add("No more mail left!");
          pas["System.SysUtils"].CloseFile(tf1);
          return;
        };
        pas["System.SysUtils"].Readln(tf1,{get: function () {
            return stitle;
          }, set: function (v) {
            stitle = v;
          }});
        pas.System.Delete({get: function () {
            return sFrom;
          }, set: function (v) {
            sFrom = v;
          }},1,5);
        pas.System.Delete({get: function () {
            return stitle;
          }, set: function (v) {
            stitle = v;
          }},1,7);
        this.redMail.SelAttributes.SetColor(255);
        this.redMail.Lines.Add("From: " + sFrom);
        this.redMail.SelAttributes.SetStyle(rtl.createSet(pas["Vcl.Graphics"].TFontStyle.fsBold));
        this.redMail.Lines.Add(stitle);
        while (slyn !== "End*") {
          pas["System.SysUtils"].Readln(tf1,{get: function () {
              return slyn;
            }, set: function (v) {
              slyn = v;
            }});
          this.redMail.Lines.Add(slyn);
        };
        pas["System.SysUtils"].AssignFile({get: function () {
            return tf2;
          }, set: function (v) {
            tf2 = v;
          }},"Temp.txt");
        pas["System.SysUtils"].Rewrite(tf2);
        while (!pas["System.SysUtils"].Eof(tf1)) {
          pas["System.SysUtils"].Readln(tf1,{get: function () {
              return slyn;
            }, set: function (v) {
              slyn = v;
            }});
          pas["System.SysUtils"].Writeln(tf2,slyn);
        };
        pas["System.SysUtils"].Rewrite(tf1);
        pas["System.SysUtils"].Reset(tf2);
        while (!pas["System.SysUtils"].Eof(tf2)) {
          pas["System.SysUtils"].Readln(tf2,{get: function () {
              return slyn;
            }, set: function (v) {
              slyn = v;
            }});
          pas["System.SysUtils"].Writeln(tf1,slyn);
        };
        pas["System.SysUtils"].CloseFile(tf1);
        pas["System.SysUtils"].CloseFile(tf2);
      };
    };
    this.btnlogout1Click = function (Sender) {
      $mod.sLoggedUser = "";
      this.EdtLUsern.SetText("");
      this.EdtLPass.SetText("");
      this.PcMain.SetActivePage(this.tsWelcome);
      this.redhouses.Lines.Clear();
    };
    this.btnback3Click = function (Sender) {
      this.Checksound(false);
      pas.Captcha_u.frmcaptcha.Reset();
      this.PcMain.SetActivePage(this.tsAdmin);
    };
    this.imgmute4Click = function (Sender) {
      this.Checksound(true);
    };
    this.imgmute5Click = function (Sender) {
      this.Checksound(true);
    };
    this.imgmute6Click = function (Sender) {
      this.Checksound(true);
    };
    this.btnRavenclawClick = function (Sender) {
      var sstoredhouse = "";
      var susername = "";
      var shouse = "";
      var slyn = "";
      var ipos = 0;
      var tf = null;
      this.redhouses.Lines.Clear();
      this.redhouses.Paragraph.SetTabCount(1);
      this.redhouses.Paragraph.SetTab(0,75);
      shouse = "Ravenclaw";
      pas["System.SysUtils"].AssignFile({get: function () {
          return tf;
        }, set: function (v) {
          tf = v;
        }},"Users.txt");
      pas["System.SysUtils"].Reset(tf);
      while (!pas["System.SysUtils"].Eof(tf)) {
        pas["System.SysUtils"].Readln(tf,{get: function () {
            return slyn;
          }, set: function (v) {
            slyn = v;
          }});
        ipos = pas.System.Pos(",",slyn);
        susername = pas.System.Copy(slyn,1,ipos - 1);
        pas.System.Delete({get: function () {
            return slyn;
          }, set: function (v) {
            slyn = v;
          }},1,ipos);
        ipos = pas.System.Pos(",",slyn);
        pas.System.Delete({get: function () {
            return slyn;
          }, set: function (v) {
            slyn = v;
          }},1,ipos);
        ipos = pas.System.Pos(",",slyn);
        pas.System.Delete({get: function () {
            return slyn;
          }, set: function (v) {
            slyn = v;
          }},1,ipos);
        ipos = pas.System.Pos(",",slyn);
        pas.System.Delete({get: function () {
            return slyn;
          }, set: function (v) {
            slyn = v;
          }},1,ipos);
        sstoredhouse = slyn;
        if (sstoredhouse === shouse) {
          this.redhouses.Lines.Add(susername + "\t" + shouse);
        };
      };
      pas["System.SysUtils"].CloseFile(tf);
    };
    this.btnhuffleClick = function (Sender) {
      var sstoredhouse = "";
      var susername = "";
      var shouse = "";
      var slyn = "";
      var ipos = 0;
      var tf = null;
      this.redhouses.Lines.Clear();
      this.redhouses.Paragraph.SetTabCount(1);
      this.redhouses.Paragraph.SetTab(0,75);
      shouse = "Hufflepuff";
      pas["System.SysUtils"].AssignFile({get: function () {
          return tf;
        }, set: function (v) {
          tf = v;
        }},"Users.txt");
      pas["System.SysUtils"].Reset(tf);
      while (!pas["System.SysUtils"].Eof(tf)) {
        pas["System.SysUtils"].Readln(tf,{get: function () {
            return slyn;
          }, set: function (v) {
            slyn = v;
          }});
        ipos = pas.System.Pos(",",slyn);
        susername = pas.System.Copy(slyn,1,ipos - 1);
        pas.System.Delete({get: function () {
            return slyn;
          }, set: function (v) {
            slyn = v;
          }},1,ipos);
        ipos = pas.System.Pos(",",slyn);
        pas.System.Delete({get: function () {
            return slyn;
          }, set: function (v) {
            slyn = v;
          }},1,ipos);
        ipos = pas.System.Pos(",",slyn);
        pas.System.Delete({get: function () {
            return slyn;
          }, set: function (v) {
            slyn = v;
          }},1,ipos);
        ipos = pas.System.Pos(",",slyn);
        pas.System.Delete({get: function () {
            return slyn;
          }, set: function (v) {
            slyn = v;
          }},1,ipos);
        sstoredhouse = slyn;
        if (sstoredhouse === shouse) {
          this.redhouses.Lines.Add(susername + "\t" + shouse);
        };
      };
      pas["System.SysUtils"].CloseFile(tf);
    };
    this.btnslythClick = function (Sender) {
      var sstoredhouse = "";
      var susername = "";
      var shouse = "";
      var slyn = "";
      var ipos = 0;
      var tf = null;
      this.redhouses.Lines.Clear();
      this.redhouses.Paragraph.SetTabCount(1);
      this.redhouses.Paragraph.SetTab(0,75);
      shouse = "Slytherin";
      pas["System.SysUtils"].AssignFile({get: function () {
          return tf;
        }, set: function (v) {
          tf = v;
        }},"Users.txt");
      pas["System.SysUtils"].Reset(tf);
      while (!pas["System.SysUtils"].Eof(tf)) {
        pas["System.SysUtils"].Readln(tf,{get: function () {
            return slyn;
          }, set: function (v) {
            slyn = v;
          }});
        ipos = pas.System.Pos(",",slyn);
        susername = pas.System.Copy(slyn,1,ipos - 1);
        pas.System.Delete({get: function () {
            return slyn;
          }, set: function (v) {
            slyn = v;
          }},1,ipos);
        ipos = pas.System.Pos(",",slyn);
        pas.System.Delete({get: function () {
            return slyn;
          }, set: function (v) {
            slyn = v;
          }},1,ipos);
        ipos = pas.System.Pos(",",slyn);
        pas.System.Delete({get: function () {
            return slyn;
          }, set: function (v) {
            slyn = v;
          }},1,ipos);
        ipos = pas.System.Pos(",",slyn);
        pas.System.Delete({get: function () {
            return slyn;
          }, set: function (v) {
            slyn = v;
          }},1,ipos);
        sstoredhouse = slyn;
        if (sstoredhouse === shouse) {
          this.redhouses.Lines.Add(susername + "\t" + shouse);
        };
      };
      pas["System.SysUtils"].CloseFile(tf);
    };
    this.btnGryfClick = function (Sender) {
      var sstoredhouse = "";
      var susername = "";
      var shouse = "";
      var slyn = "";
      var ipos = 0;
      var tf = null;
      this.redhouses.Lines.Clear();
      this.redhouses.Paragraph.SetTabCount(1);
      this.redhouses.Paragraph.SetTab(0,75);
      shouse = "Gryffindor";
      pas["System.SysUtils"].AssignFile({get: function () {
          return tf;
        }, set: function (v) {
          tf = v;
        }},"Users.txt");
      pas["System.SysUtils"].Reset(tf);
      while (!pas["System.SysUtils"].Eof(tf)) {
        pas["System.SysUtils"].Readln(tf,{get: function () {
            return slyn;
          }, set: function (v) {
            slyn = v;
          }});
        ipos = pas.System.Pos(",",slyn);
        susername = pas.System.Copy(slyn,1,ipos - 1);
        pas.System.Delete({get: function () {
            return slyn;
          }, set: function (v) {
            slyn = v;
          }},1,ipos);
        ipos = pas.System.Pos(",",slyn);
        pas.System.Delete({get: function () {
            return slyn;
          }, set: function (v) {
            slyn = v;
          }},1,ipos);
        ipos = pas.System.Pos(",",slyn);
        pas.System.Delete({get: function () {
            return slyn;
          }, set: function (v) {
            slyn = v;
          }},1,ipos);
        ipos = pas.System.Pos(",",slyn);
        pas.System.Delete({get: function () {
            return slyn;
          }, set: function (v) {
            slyn = v;
          }},1,ipos);
        sstoredhouse = slyn;
        if (sstoredhouse === shouse) {
          this.redhouses.Lines.Add(susername + "\t" + shouse);
        };
      };
      pas["System.SysUtils"].CloseFile(tf);
    };
  });
  this.frmMain = null;
  this.bsound = false;
  this.sHouse = "";
  this.iyear = 0;
  this.sLoggedUser = "";
  this.susern = "";
  this.spass = "";
  this.sDOB = "";
  this.sstatus = "";
  this.sbyear = "";
  this.scpass = "";
  this.iAge = 0;
  this.cHousecl = 0;
},["Captcha_u","Errormessage_u"]);
rtl.module("program",["System","System.Classes","System.SysUtils","Vcl.Graphics","Vcl.Controls","Vcl.Forms","Vcl.Dialogs","Vcl.ExtCtrls","Vcl.StdCtrls","Vcl.Buttons","Vcl.ComCtrls","Vcl.MPlayer","PAT_u","Captcha_u","Loggedin_u","Errormessage_u"],function () {
  "use strict";
  var $mod = this;
  this.Init = function (h, s) {
    VCL.init(h, JSON.parse(s));
  };
  this.Place = function (h, parent, s) {
    VCL.parent(h, parent); VCL.init(h, JSON.parse(s));
  };
  this.Build = function () {
    pas.PAT_u.frmMain = pas.PAT_u.TfrmMain.$create("Create$1",[null]);
    pas.PAT_u.frmMain.Name = "frmMain";
    $mod.Init(pas.PAT_u.frmMain.H,'{"w": 706, "h": 412, "text": "Hogwarts school of witchcraft and wizardry", "color": 15790320, "fontPx": 15, "fontName": "Tahoma"}');
    pas.PAT_u.frmMain.OnActivate = rtl.createCallback(pas.PAT_u.frmMain,"FormActivate");
    pas.PAT_u.frmMain.PcMain = pas["Vcl.ComCtrls"].TPageControl.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.PcMain.Name = "PcMain";
    $mod.Place(pas.PAT_u.frmMain.PcMain.H,pas.PAT_u.frmMain.H,'{"x": 0, "y": 0, "w": 706, "h": 412, "hint": "Muggle = robot", "fontPx": 11, "fontName": "Arial Narrow", "fontColor": 16777215, "bold": true, "underline": false}');
    pas.PAT_u.frmMain.tsWelcome = pas["Vcl.ComCtrls"].TTabSheet.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.tsWelcome.Name = "tsWelcome";
    $mod.Place(pas.PAT_u.frmMain.tsWelcome.H,pas.PAT_u.frmMain.PcMain.H,'{"x": 0, "y": 0, "w": 706, "h": 412, "fontPx": 11, "fontName": "Arial Narrow", "fontColor": 16777215, "bold": false, "underline": false}');
    pas.PAT_u.frmMain.imgWelcome = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.imgWelcome.Name = "imgWelcome";
    $mod.Place(pas.PAT_u.frmMain.imgWelcome.H,pas.PAT_u.frmMain.tsWelcome.H,'{"x": 0, "y": 0, "w": 706, "h": 412, "pic": "dfm_frmmain_imgwelcome", "stretch": true}');
    pas.PAT_u.frmMain.lblwc = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.lblwc.Name = "lblwc";
    $mod.Place(pas.PAT_u.frmMain.lblwc.H,pas.PAT_u.frmMain.tsWelcome.H,'{"x": 224, "y": 32, "w": 269, "h": 103, "text": "Welcome", "fontPx": 64, "fontName": "Viner Hand ITC", "fontColor": 16777215, "bold": true, "underline": false}');
    pas.PAT_u.frmMain.imgmute1 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.imgmute1.Name = "imgmute1";
    $mod.Place(pas.PAT_u.frmMain.imgmute1.H,pas.PAT_u.frmMain.tsWelcome.H,'{"x": 650, "y": 363, "w": 51, "h": 41, "pic": "dfm_frmmain_imgmute1", "stretch": true, "cursor": 1}');
    pas.PAT_u.frmMain.imgmute1.OnClick = rtl.createCallback(pas.PAT_u.frmMain,"imgmute1Click");
    pas.PAT_u.frmMain.bitbtnLogin = pas["Vcl.Buttons"].TBitBtn.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.bitbtnLogin.Name = "bitbtnLogin";
    $mod.Place(pas.PAT_u.frmMain.bitbtnLogin.H,pas.PAT_u.frmMain.tsWelcome.H,'{"x": 192, "y": 304, "w": 143, "h": 57, "glyph": "dfm_frmmain_bitbtnlogin", "margin": 0, "text": "Login", "fontPx": 29, "fontName": "Arial", "fontColor": 0, "bold": true, "underline": false, "cursor": 1}');
    pas.PAT_u.frmMain.bitbtnLogin.OnClick = rtl.createCallback(pas.PAT_u.frmMain,"bitbtnLoginClick");
    pas.PAT_u.frmMain.bitbtnSignUp = pas["Vcl.Buttons"].TBitBtn.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.bitbtnSignUp.Name = "bitbtnSignUp";
    $mod.Place(pas.PAT_u.frmMain.bitbtnSignUp.H,pas.PAT_u.frmMain.tsWelcome.H,'{"x": 377, "y": 304, "w": 169, "h": 57, "glyph": "dfm_frmmain_bitbtnsignup", "margin": 0, "text": "Sign up", "fontPx": 29, "fontName": "Arial", "fontColor": 0, "bold": true, "underline": false, "cursor": 1}');
    pas.PAT_u.frmMain.bitbtnSignUp.OnClick = rtl.createCallback(pas.PAT_u.frmMain,"bitbtnSignUpClick");
    pas.PAT_u.frmMain.mpbackground1 = pas["Vcl.MPlayer"].TMediaPlayer.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.mpbackground1.Name = "mpbackground1";
    $mod.Place(pas.PAT_u.frmMain.mpbackground1.H,pas.PAT_u.frmMain.tsWelcome.H,'{"x": 0, "y": -4, "w": 253, "h": 30, "visible": false}');
    pas.PAT_u.frmMain.tsSignup = pas["Vcl.ComCtrls"].TTabSheet.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.tsSignup.Name = "tsSignup";
    $mod.Place(pas.PAT_u.frmMain.tsSignup.H,pas.PAT_u.frmMain.PcMain.H,'{"x": 0, "y": 0, "w": 706, "h": 412, "fontPx": 11, "fontName": "Arial Narrow", "fontColor": 16777215, "bold": false, "underline": false}');
    pas.PAT_u.frmMain.imgSignup = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.imgSignup.Name = "imgSignup";
    $mod.Place(pas.PAT_u.frmMain.imgSignup.H,pas.PAT_u.frmMain.tsSignup.H,'{"x": 0, "y": 0, "w": 706, "h": 412, "pic": "dfm_frmmain_imgsignup", "stretch": true}');
    pas.PAT_u.frmMain.lblusern = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.lblusern.Name = "lblusern";
    $mod.Place(pas.PAT_u.frmMain.lblusern.H,pas.PAT_u.frmMain.tsSignup.H,'{"x": 287, "y": 35, "w": 123, "h": 39, "text": "Username:", "fontPx": 24, "fontName": "Viner Hand ITC", "fontColor": 16777215, "bold": true, "underline": false}');
    pas.PAT_u.frmMain.lblpass = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.lblpass.Name = "lblpass";
    $mod.Place(pas.PAT_u.frmMain.lblpass.H,pas.PAT_u.frmMain.tsSignup.H,'{"x": 296, "y": 70, "w": 114, "h": 39, "text": "Password:", "fontPx": 24, "fontName": "Viner Hand ITC", "fontColor": 16777215, "bold": true, "underline": false}');
    pas.PAT_u.frmMain.lblcpass = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.lblcpass.Name = "lblcpass";
    $mod.Place(pas.PAT_u.frmMain.lblcpass.H,pas.PAT_u.frmMain.tsSignup.H,'{"x": 194, "y": 104, "w": 216, "h": 39, "text": "Confirm password:", "fontPx": 24, "fontName": "Viner Hand ITC", "fontColor": 16777215, "bold": true, "underline": false}');
    pas.PAT_u.frmMain.Imgmute2 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.Imgmute2.Name = "Imgmute2";
    $mod.Place(pas.PAT_u.frmMain.Imgmute2.H,pas.PAT_u.frmMain.tsSignup.H,'{"x": 650, "y": 364, "w": 51, "h": 41, "pic": "dfm_frmmain_imgmute2", "stretch": true, "cursor": 1}');
    pas.PAT_u.frmMain.Imgmute2.OnClick = rtl.createCallback(pas.PAT_u.frmMain,"Imgmute2Click");
    pas.PAT_u.frmMain.imgwarning = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.imgwarning.Name = "imgwarning";
    $mod.Place(pas.PAT_u.frmMain.imgwarning.H,pas.PAT_u.frmMain.tsSignup.H,'{"x": 622, "y": 109, "w": 33, "h": 27, "pic": "dfm_frmmain_imgwarning", "stretch": true, "proportional": true, "visible": false, "hint": "Your passwords do not match", "showHint": true, "cursor": 2}');
    pas.PAT_u.frmMain.lblDOB = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.lblDOB.Name = "lblDOB";
    $mod.Place(pas.PAT_u.frmMain.lblDOB.H,pas.PAT_u.frmMain.tsSignup.H,'{"x": 247, "y": 143, "w": 163, "h": 39, "text": "Date of birth:", "fontPx": 24, "fontName": "Viner Hand ITC", "fontColor": 16777215, "bold": true, "underline": false}');
    pas.PAT_u.frmMain.lblSignupWc = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.lblSignupWc.Name = "lblSignupWc";
    $mod.Place(pas.PAT_u.frmMain.lblSignupWc.H,pas.PAT_u.frmMain.tsSignup.H,'{"x": 32, "y": 27, "w": 122, "h": 52, "text": "Sign up", "fontPx": 32, "fontName": "Viner Hand ITC", "fontColor": 16777215, "bold": true, "underline": false}');
    pas.PAT_u.frmMain.edtUsern = pas["Vcl.StdCtrls"].TEdit.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.edtUsern.Name = "edtUsern";
    $mod.Place(pas.PAT_u.frmMain.edtUsern.H,pas.PAT_u.frmMain.tsSignup.H,'{"x": 416, "y": 38, "w": 164, "h": 30, "maxLength": 12, "textHint": "Username", "fontPx": 19, "fontName": "Arial", "fontColor": 0, "bold": false, "underline": false}');
    pas.PAT_u.frmMain.edtUsern.OnChange = rtl.createCallback(pas.PAT_u.frmMain,"edtUsernChange");
    pas.PAT_u.frmMain.edtUsern.OnExit = rtl.createCallback(pas.PAT_u.frmMain,"edtUsernExit");
    pas.PAT_u.frmMain.EdtPass = pas["Vcl.StdCtrls"].TEdit.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.EdtPass.Name = "EdtPass";
    $mod.Place(pas.PAT_u.frmMain.EdtPass.H,pas.PAT_u.frmMain.tsSignup.H,'{"x": 416, "y": 73, "w": 164, "h": 30, "maxLength": 25, "textHint": "Password", "password": true, "fontPx": 19, "fontName": "Arial", "fontColor": 0, "bold": false, "underline": false}');
    pas.PAT_u.frmMain.EdtPass.OnChange = rtl.createCallback(pas.PAT_u.frmMain,"EdtPassChange");
    pas.PAT_u.frmMain.EdtPass.OnExit = rtl.createCallback(pas.PAT_u.frmMain,"EdtPassExit");
    pas.PAT_u.frmMain.edtCPass = pas["Vcl.StdCtrls"].TEdit.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.edtCPass.Name = "edtCPass";
    $mod.Place(pas.PAT_u.frmMain.edtCPass.H,pas.PAT_u.frmMain.tsSignup.H,'{"x": 416, "y": 109, "w": 164, "h": 30, "maxLength": 25, "textHint": "Confirm Password", "password": true, "fontPx": 19, "fontName": "Arial", "fontColor": 0, "bold": false, "underline": false}');
    pas.PAT_u.frmMain.edtCPass.OnChange = rtl.createCallback(pas.PAT_u.frmMain,"edtCPassChange");
    pas.PAT_u.frmMain.edtCPass.OnExit = rtl.createCallback(pas.PAT_u.frmMain,"edtCPassExit");
    pas.PAT_u.frmMain.rgpRobot = pas["Vcl.ExtCtrls"].TRadioGroup.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.rgpRobot.Name = "rgpRobot";
    $mod.Place(pas.PAT_u.frmMain.rgpRobot.H,pas.PAT_u.frmMain.tsSignup.H,'{"x": 416, "y": 181, "w": 164, "h": 81, "hint": "Muggle = robot", "showHint": true, "items": ["Yes", "No"], "text": "Are you a muggle?", "color": 16777215, "fontPx": 19, "fontName": "Arial Narrow", "fontColor": 16777215, "bold": true, "underline": false}');
    pas.PAT_u.frmMain.rgpRobot.OnClick = rtl.createCallback(pas.PAT_u.frmMain,"rgpRobotClick");
    pas.PAT_u.frmMain.btnSignup = pas["Vcl.Buttons"].TBitBtn.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.btnSignup.Name = "btnSignup";
    $mod.Place(pas.PAT_u.frmMain.btnSignup.H,pas.PAT_u.frmMain.tsSignup.H,'{"x": 312, "y": 268, "w": 268, "h": 60, "glyph": "dfm_frmmain_btnsignup", "margin": 0, "wrap": true, "text": "Get Sorted into a House", "fontPx": 21, "fontName": "Arial Narrow", "fontColor": 0, "bold": true, "underline": false, "cursor": 1}');
    pas.PAT_u.frmMain.btnSignup.OnClick = rtl.createCallback(pas.PAT_u.frmMain,"btnSignupClick");
    pas.PAT_u.frmMain.btnBack1 = pas["Vcl.Buttons"].TBitBtn.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.btnBack1.Name = "btnBack1";
    $mod.Place(pas.PAT_u.frmMain.btnBack1.H,pas.PAT_u.frmMain.tsSignup.H,'{"x": 0, "y": 356, "w": 73, "h": 51, "glyph": "dfm_frmmain_btnback1", "margin": 0, "text": "Back", "fontPx": 21, "fontName": "Arial", "fontColor": 0, "bold": true, "underline": false, "layout": "blGlyphTop", "cursor": 1}');
    pas.PAT_u.frmMain.btnBack1.OnClick = rtl.createCallback(pas.PAT_u.frmMain,"btnBack1Click");
    pas.PAT_u.frmMain.btnShowpass = pas["Vcl.Buttons"].TBitBtn.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.btnShowpass.Name = "btnShowpass";
    $mod.Place(pas.PAT_u.frmMain.btnShowpass.H,pas.PAT_u.frmMain.tsSignup.H,'{"x": 580, "y": 73, "w": 41, "h": 28, "glyph": "dfm_frmmain_btnshowpass", "cursor": 1}');
    pas.PAT_u.frmMain.btnShowpass.OnMouseDown = rtl.createCallback(pas.PAT_u.frmMain,"btnShowpassMouseDown");
    pas.PAT_u.frmMain.btnShowpass.OnMouseUp = rtl.createCallback(pas.PAT_u.frmMain,"btnShowpassMouseUp");
    pas.PAT_u.frmMain.btnShowpass.OnMouseLeave = rtl.createCallback(pas.PAT_u.frmMain,"btnShowpassMouseLeave");
    pas.PAT_u.frmMain.btnshowcpass = pas["Vcl.Buttons"].TBitBtn.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.btnshowcpass.Name = "btnshowcpass";
    $mod.Place(pas.PAT_u.frmMain.btnshowcpass.H,pas.PAT_u.frmMain.tsSignup.H,'{"x": 580, "y": 109, "w": 41, "h": 28, "glyph": "dfm_frmmain_btnshowcpass", "cursor": 1}');
    pas.PAT_u.frmMain.btnshowcpass.OnMouseDown = rtl.createCallback(pas.PAT_u.frmMain,"btnshowcpassMouseDown");
    pas.PAT_u.frmMain.btnshowcpass.OnMouseUp = rtl.createCallback(pas.PAT_u.frmMain,"btnshowcpassMouseUp");
    pas.PAT_u.frmMain.btnshowcpass.OnMouseLeave = rtl.createCallback(pas.PAT_u.frmMain,"btnshowcpassMouseLeave");
    pas.PAT_u.frmMain.DtpDob = pas["Vcl.ComCtrls"].TDateTimePicker.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.DtpDob.Name = "DtpDob";
    $mod.Place(pas.PAT_u.frmMain.DtpDob.H,pas.PAT_u.frmMain.tsSignup.H,'{"x": 416, "y": 145, "w": 164, "h": 30, "hint": "YYYY/MM/DD", "showHint": true, "fontPx": 19, "fontName": "Arial", "fontColor": 0, "bold": false, "underline": false, "date": 38670.0}');
    pas.PAT_u.frmMain.tsSorting = pas["Vcl.ComCtrls"].TTabSheet.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.tsSorting.Name = "tsSorting";
    $mod.Place(pas.PAT_u.frmMain.tsSorting.H,pas.PAT_u.frmMain.PcMain.H,'{"x": 0, "y": 0, "w": 706, "h": 412, "fontPx": 11, "fontName": "Arial Narrow", "fontColor": 16777215, "bold": false, "underline": false}');
    pas.PAT_u.frmMain.imgSorting = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.imgSorting.Name = "imgSorting";
    $mod.Place(pas.PAT_u.frmMain.imgSorting.H,pas.PAT_u.frmMain.tsSorting.H,'{"x": 0, "y": 0, "w": 706, "h": 412, "pic": "dfm_frmmain_imgsorting", "stretch": true}');
    pas.PAT_u.frmMain.imgSort = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.imgSort.Name = "imgSort";
    $mod.Place(pas.PAT_u.frmMain.imgSort.H,pas.PAT_u.frmMain.tsSorting.H,'{"x": 200, "y": -16, "w": 297, "h": 409, "pic": "dfm_frmmain_imgsort", "stretch": true}');
    pas.PAT_u.frmMain.lblcaptcha = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.lblcaptcha.Name = "lblcaptcha";
    $mod.Place(pas.PAT_u.frmMain.lblcaptcha.H,pas.PAT_u.frmMain.tsSorting.H,'{"x": 278, "y": 103, "w": 136, "h": 19, "visible": false, "text": "Click to continue", "fontPx": 16, "fontName": "Tahoma", "fontColor": 65535, "bold": true, "underline": false}');
    pas.PAT_u.frmMain.btnStartcaptcha = pas["Vcl.Buttons"].TBitBtn.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.btnStartcaptcha.Name = "btnStartcaptcha";
    $mod.Place(pas.PAT_u.frmMain.btnStartcaptcha.H,pas.PAT_u.frmMain.tsSorting.H,'{"x": 269, "y": 128, "w": 155, "h": 137, "visible": false, "text": "Welcome to ", "fontPx": 15, "fontName": "Arial Narrow", "fontColor": 0, "bold": true, "underline": false, "layout": "blGlyphBottom", "cursor": 1}');
    pas.PAT_u.frmMain.btnStartcaptcha.OnClick = rtl.createCallback(pas.PAT_u.frmMain,"btnStartcaptchaClick");
    pas.PAT_u.frmMain.tsLogin = pas["Vcl.ComCtrls"].TTabSheet.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.tsLogin.Name = "tsLogin";
    $mod.Place(pas.PAT_u.frmMain.tsLogin.H,pas.PAT_u.frmMain.PcMain.H,'{"x": 0, "y": 0, "w": 706, "h": 412, "fontPx": 11, "fontName": "Arial Narrow", "fontColor": 16777215, "bold": false, "underline": false}');
    pas.PAT_u.frmMain.imgLogin = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.imgLogin.Name = "imgLogin";
    $mod.Place(pas.PAT_u.frmMain.imgLogin.H,pas.PAT_u.frmMain.tsLogin.H,'{"x": 0, "y": 0, "w": 706, "h": 412, "pic": "dfm_frmmain_imglogin", "stretch": true}');
    pas.PAT_u.frmMain.lblLWc = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.lblLWc.Name = "lblLWc";
    $mod.Place(pas.PAT_u.frmMain.lblLWc.H,pas.PAT_u.frmMain.tsLogin.H,'{"x": 106, "y": 16, "w": 504, "h": 78, "text": "Login to your account", "fontPx": 48, "fontName": "Viner Hand ITC", "fontColor": 255, "bold": true, "underline": false}');
    pas.PAT_u.frmMain.lblLusern = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.lblLusern.Name = "lblLusern";
    $mod.Place(pas.PAT_u.frmMain.lblLusern.H,pas.PAT_u.frmMain.tsLogin.H,'{"x": 134, "y": 115, "w": 132, "h": 32, "text": "Username:", "color": 16711935, "fontPx": 27, "fontName": "Arial", "fontColor": 65535, "bold": false, "underline": false}');
    pas.PAT_u.frmMain.lblLpass = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.lblLpass.Name = "lblLpass";
    $mod.Place(pas.PAT_u.frmMain.lblLpass.H,pas.PAT_u.frmMain.tsLogin.H,'{"x": 140, "y": 162, "w": 126, "h": 32, "text": "Password:", "fontPx": 27, "fontName": "Arial", "fontColor": 65535, "bold": false, "underline": false}');
    pas.PAT_u.frmMain.imgmute3 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.imgmute3.Name = "imgmute3";
    $mod.Place(pas.PAT_u.frmMain.imgmute3.H,pas.PAT_u.frmMain.tsLogin.H,'{"x": 651, "y": 364, "w": 51, "h": 41, "pic": "dfm_frmmain_imgmute3", "stretch": true, "cursor": 1}');
    pas.PAT_u.frmMain.imgmute3.OnClick = rtl.createCallback(pas.PAT_u.frmMain,"Imgmute3Click");
    pas.PAT_u.frmMain.EdtLUsern = pas["Vcl.StdCtrls"].TEdit.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.EdtLUsern.Name = "EdtLUsern";
    $mod.Place(pas.PAT_u.frmMain.EdtLUsern.H,pas.PAT_u.frmMain.tsLogin.H,'{"x": 272, "y": 112, "w": 257, "h": 40, "maxLength": 12, "textHint": "Username", "fontPx": 27, "fontName": "Arial", "fontColor": 0, "bold": false, "underline": false}');
    pas.PAT_u.frmMain.EdtLUsern.OnChange = rtl.createCallback(pas.PAT_u.frmMain,"EdtLUsernChange");
    pas.PAT_u.frmMain.EdtLUsern.OnExit = rtl.createCallback(pas.PAT_u.frmMain,"EdtLUsernExit");
    pas.PAT_u.frmMain.EdtLPass = pas["Vcl.StdCtrls"].TEdit.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.EdtLPass.Name = "EdtLPass";
    $mod.Place(pas.PAT_u.frmMain.EdtLPass.H,pas.PAT_u.frmMain.tsLogin.H,'{"x": 272, "y": 157, "w": 257, "h": 41, "maxLength": 25, "textHint": "Password", "password": true, "fontPx": 29, "fontName": "Arial", "fontColor": 0, "bold": false, "underline": false}');
    pas.PAT_u.frmMain.EdtLPass.OnChange = rtl.createCallback(pas.PAT_u.frmMain,"EdtLPassChange");
    pas.PAT_u.frmMain.EdtLPass.OnExit = rtl.createCallback(pas.PAT_u.frmMain,"EdtLPassExit");
    pas.PAT_u.frmMain.btnLogin = pas["Vcl.Buttons"].TBitBtn.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.btnLogin.Name = "btnLogin";
    $mod.Place(pas.PAT_u.frmMain.btnLogin.H,pas.PAT_u.frmMain.tsLogin.H,'{"x": 272, "y": 204, "w": 257, "h": 50, "glyph": "dfm_frmmain_btnlogin", "text": "Login", "fontPx": 37, "fontName": "Arial Narrow", "fontColor": 0, "bold": true, "underline": false, "layout": "blGlyphRight", "cursor": 1}');
    pas.PAT_u.frmMain.btnLogin.OnClick = rtl.createCallback(pas.PAT_u.frmMain,"btnLoginClick");
    pas.PAT_u.frmMain.btnback2 = pas["Vcl.Buttons"].TBitBtn.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.btnback2.Name = "btnback2";
    $mod.Place(pas.PAT_u.frmMain.btnback2.H,pas.PAT_u.frmMain.tsLogin.H,'{"x": 0, "y": 351, "w": 73, "h": 54, "glyph": "dfm_frmmain_btnback2", "margin": 0, "text": "Back", "fontPx": 21, "fontName": "Arial", "fontColor": 0, "bold": true, "underline": false, "layout": "blGlyphTop", "cursor": 1}');
    pas.PAT_u.frmMain.btnback2.OnClick = rtl.createCallback(pas.PAT_u.frmMain,"btnback2Click");
    pas.PAT_u.frmMain.btnlshowpass = pas["Vcl.Buttons"].TBitBtn.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.btnlshowpass.Name = "btnlshowpass";
    $mod.Place(pas.PAT_u.frmMain.btnlshowpass.H,pas.PAT_u.frmMain.tsLogin.H,'{"x": 529, "y": 157, "w": 40, "h": 40, "glyph": "dfm_frmmain_btnlshowpass", "margin": 0}');
    pas.PAT_u.frmMain.btnlshowpass.OnMouseDown = rtl.createCallback(pas.PAT_u.frmMain,"btnlshowpassMouseDown");
    pas.PAT_u.frmMain.btnlshowpass.OnMouseUp = rtl.createCallback(pas.PAT_u.frmMain,"btnlshowpassMouseUp");
    pas.PAT_u.frmMain.btnlshowpass.OnMouseLeave = rtl.createCallback(pas.PAT_u.frmMain,"btnlshowpassMouseLeave");
    pas.PAT_u.frmMain.tsLoggedIn = pas["Vcl.ComCtrls"].TTabSheet.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.tsLoggedIn.Name = "tsLoggedIn";
    $mod.Place(pas.PAT_u.frmMain.tsLoggedIn.H,pas.PAT_u.frmMain.PcMain.H,'{"x": 0, "y": 0, "w": 706, "h": 412}');
    pas.PAT_u.frmMain.imgloggedinbg = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.imgloggedinbg.Name = "imgloggedinbg";
    $mod.Place(pas.PAT_u.frmMain.imgloggedinbg.H,pas.PAT_u.frmMain.tsLoggedIn.H,'{"x": 0, "y": 0, "w": 706, "h": 412, "pic": "dfm_frmmain_imgloggedinbg", "stretch": true}');
    pas.PAT_u.frmMain.lbluserwc = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.lbluserwc.Name = "lbluserwc";
    $mod.Place(pas.PAT_u.frmMain.lbluserwc.H,pas.PAT_u.frmMain.tsLoggedIn.H,'{"x": 32, "y": 12, "w": 160, "h": 57, "text": "Welcome ", "fontPx": 35, "fontName": "Viner Hand ITC", "fontColor": 16777215, "bold": true, "underline": false}');
    pas.PAT_u.frmMain.lbluser = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.lbluser.Name = "lbluser";
    $mod.Place(pas.PAT_u.frmMain.lbluser.H,pas.PAT_u.frmMain.tsLoggedIn.H,'{"x": 198, "y": 15, "w": 111, "h": 41, "text": "lbluser", "fontPx": 35, "fontName": "Arial", "fontColor": 16776960, "bold": true, "underline": true}');
    pas.PAT_u.frmMain.imgmute6 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.imgmute6.Name = "imgmute6";
    $mod.Place(pas.PAT_u.frmMain.imgmute6.H,pas.PAT_u.frmMain.tsLoggedIn.H,'{"x": 651, "y": 364, "w": 51, "h": 41, "pic": "dfm_frmmain_imgmute6", "stretch": true}');
    pas.PAT_u.frmMain.imgmute6.OnClick = rtl.createCallback(pas.PAT_u.frmMain,"imgmute6Click");
    pas.PAT_u.frmMain.btnsendmail = pas["Vcl.Buttons"].TBitBtn.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.btnsendmail.Name = "btnsendmail";
    $mod.Place(pas.PAT_u.frmMain.btnsendmail.H,pas.PAT_u.frmMain.tsLoggedIn.H,'{"x": 32, "y": 155, "w": 224, "h": 76, "glyph": "dfm_frmmain_btnsendmail", "margin": 0, "wrap": true, "text": "Send a letter to Dumbledore", "fontPx": 19, "fontName": "Arial", "fontColor": 0, "bold": true, "underline": false}');
    pas.PAT_u.frmMain.btnsendmail.OnClick = rtl.createCallback(pas.PAT_u.frmMain,"btnsendmailClick");
    pas.PAT_u.frmMain.btnlogout = pas["Vcl.StdCtrls"].TButton.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.btnlogout.Name = "btnlogout";
    $mod.Place(pas.PAT_u.frmMain.btnlogout.H,pas.PAT_u.frmMain.tsLoggedIn.H,'{"x": 616, "y": 0, "w": 84, "h": 34, "text": "Log out", "fontPx": 19, "fontName": "Arial", "fontColor": 16777215, "bold": true, "underline": false}');
    pas.PAT_u.frmMain.btnlogout.OnClick = rtl.createCallback(pas.PAT_u.frmMain,"btnlogoutClick");
    pas.PAT_u.frmMain.tsAdmin = pas["Vcl.ComCtrls"].TTabSheet.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.tsAdmin.Name = "tsAdmin";
    $mod.Place(pas.PAT_u.frmMain.tsAdmin.H,pas.PAT_u.frmMain.PcMain.H,'{"x": 0, "y": 0, "w": 706, "h": 412}');
    pas.PAT_u.frmMain.imgadminbg = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.imgadminbg.Name = "imgadminbg";
    $mod.Place(pas.PAT_u.frmMain.imgadminbg.H,pas.PAT_u.frmMain.tsAdmin.H,'{"x": 0, "y": 0, "w": 706, "h": 412, "pic": "dfm_frmmain_imgadminbg", "stretch": true}');
    pas.PAT_u.frmMain.imgmute5 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.imgmute5.Name = "imgmute5";
    $mod.Place(pas.PAT_u.frmMain.imgmute5.H,pas.PAT_u.frmMain.tsAdmin.H,'{"x": 651, "y": 364, "w": 51, "h": 41, "pic": "dfm_frmmain_imgmute5", "stretch": true}');
    pas.PAT_u.frmMain.imgmute5.OnClick = rtl.createCallback(pas.PAT_u.frmMain,"imgmute5Click");
    pas.PAT_u.frmMain.btnviewmail = pas["Vcl.StdCtrls"].TButton.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.btnviewmail.Name = "btnviewmail";
    $mod.Place(pas.PAT_u.frmMain.btnviewmail.H,pas.PAT_u.frmMain.tsAdmin.H,'{"x": 258, "y": 314, "w": 205, "h": 34, "text": "View Mail", "fontPx": 19, "fontName": "Arial", "fontColor": 16777215, "bold": true, "underline": false}');
    pas.PAT_u.frmMain.btnviewmail.OnClick = rtl.createCallback(pas.PAT_u.frmMain,"btnviewmailClick");
    pas.PAT_u.frmMain.btnlogout1 = pas["Vcl.StdCtrls"].TButton.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.btnlogout1.Name = "btnlogout1";
    $mod.Place(pas.PAT_u.frmMain.btnlogout1.H,pas.PAT_u.frmMain.tsAdmin.H,'{"x": 611, "y": -4, "w": 87, "h": 34, "text": "Log out", "fontPx": 19, "fontName": "Arial", "fontColor": 16777215, "bold": true, "underline": false}');
    pas.PAT_u.frmMain.btnlogout1.OnClick = rtl.createCallback(pas.PAT_u.frmMain,"btnlogout1Click");
    pas.PAT_u.frmMain.btnslyth = pas["Vcl.StdCtrls"].TButton.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.btnslyth.Name = "btnslyth";
    $mod.Place(pas.PAT_u.frmMain.btnslyth.H,pas.PAT_u.frmMain.tsAdmin.H,'{"x": 1, "y": 244, "w": 98, "h": 39, "text": "View slytherins", "fontPx": 15, "fontName": "Arial Narrow", "fontColor": 16777215, "bold": false, "underline": false}');
    pas.PAT_u.frmMain.btnslyth.OnClick = rtl.createCallback(pas.PAT_u.frmMain,"btnslythClick");
    pas.PAT_u.frmMain.btnGryf = pas["Vcl.StdCtrls"].TButton.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.btnGryf.Name = "btnGryf";
    $mod.Place(pas.PAT_u.frmMain.btnGryf.H,pas.PAT_u.frmMain.tsAdmin.H,'{"x": 98, "y": 244, "w": 107, "h": 39, "text": "View Gryffindors", "fontPx": 15, "fontName": "Arial Narrow", "fontColor": 16777215, "bold": false, "underline": false}');
    pas.PAT_u.frmMain.btnGryf.OnClick = rtl.createCallback(pas.PAT_u.frmMain,"btnGryfClick");
    pas.PAT_u.frmMain.btnhuffle = pas["Vcl.StdCtrls"].TButton.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.btnhuffle.Name = "btnhuffle";
    $mod.Place(pas.PAT_u.frmMain.btnhuffle.H,pas.PAT_u.frmMain.tsAdmin.H,'{"x": 1, "y": 282, "w": 98, "h": 39, "text": "View hufflepuffs", "fontPx": 15, "fontName": "Arial Narrow", "fontColor": 16777215, "bold": false, "underline": false}');
    pas.PAT_u.frmMain.btnhuffle.OnClick = rtl.createCallback(pas.PAT_u.frmMain,"btnhuffleClick");
    pas.PAT_u.frmMain.btnRavenclaw = pas["Vcl.StdCtrls"].TButton.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.btnRavenclaw.Name = "btnRavenclaw";
    $mod.Place(pas.PAT_u.frmMain.btnRavenclaw.H,pas.PAT_u.frmMain.tsAdmin.H,'{"x": 98, "y": 282, "w": 107, "h": 39, "text": "View Ravenclaws", "fontPx": 15, "fontName": "Arial Narrow", "fontColor": 16777215, "bold": false, "underline": false}');
    pas.PAT_u.frmMain.btnRavenclaw.OnClick = rtl.createCallback(pas.PAT_u.frmMain,"btnRavenclawClick");
    pas.PAT_u.frmMain.redhouses = pas["Vcl.ComCtrls"].TRichEdit.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.redhouses.Name = "redhouses";
    $mod.Place(pas.PAT_u.frmMain.redhouses.H,pas.PAT_u.frmMain.tsAdmin.H,'{"x": 1, "y": 0, "w": 206, "h": 245, "fontPx": 16, "fontName": "Arial Narrow", "fontColor": 0, "bold": true, "underline": false}');
    pas.PAT_u.frmMain.tsMail = pas["Vcl.ComCtrls"].TTabSheet.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.tsMail.Name = "tsMail";
    $mod.Place(pas.PAT_u.frmMain.tsMail.H,pas.PAT_u.frmMain.PcMain.H,'{"x": 0, "y": 0, "w": 706, "h": 412}');
    pas.PAT_u.frmMain.pnlViewmail = pas["Vcl.ExtCtrls"].TPanel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.pnlViewmail.Name = "pnlViewmail";
    $mod.Place(pas.PAT_u.frmMain.pnlViewmail.H,pas.PAT_u.frmMain.tsMail.H,'{"x": 0, "y": 0, "w": 706, "h": 412, "text": "pnlViewmail", "color": 0}');
    pas.PAT_u.frmMain.imgmute4 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.imgmute4.Name = "imgmute4";
    $mod.Place(pas.PAT_u.frmMain.imgmute4.H,pas.PAT_u.frmMain.pnlViewmail.H,'{"x": 651, "y": 364, "w": 51, "h": 41, "pic": "dfm_frmmain_imgmute4", "stretch": true}');
    pas.PAT_u.frmMain.imgmute4.OnClick = rtl.createCallback(pas.PAT_u.frmMain,"imgmute4Click");
    pas.PAT_u.frmMain.redMail = pas["Vcl.ComCtrls"].TRichEdit.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.redMail.Name = "redMail";
    $mod.Place(pas.PAT_u.frmMain.redMail.H,pas.PAT_u.frmMain.pnlViewmail.H,'{"x": 118, "y": 0, "w": 473, "h": 334, "enabled": false, "fontPx": 16, "fontName": "Viner Hand ITC", "fontColor": 0, "bold": false, "underline": false}');
    pas.PAT_u.frmMain.btnNextmail = pas["Vcl.StdCtrls"].TButton.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.btnNextmail.Name = "btnNextmail";
    $mod.Place(pas.PAT_u.frmMain.btnNextmail.H,pas.PAT_u.frmMain.pnlViewmail.H,'{"x": 118, "y": 340, "w": 473, "h": 65, "text": "Next Mail", "fontPx": 40, "fontName": "Arial", "fontColor": 0, "bold": true, "underline": false}');
    pas.PAT_u.frmMain.btnNextmail.OnClick = rtl.createCallback(pas.PAT_u.frmMain,"btnNextmailClick");
    pas.PAT_u.frmMain.btnback3 = pas["Vcl.Buttons"].TBitBtn.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.btnback3.Name = "btnback3";
    $mod.Place(pas.PAT_u.frmMain.btnback3.H,pas.PAT_u.frmMain.tsMail.H,'{"x": 0, "y": 352, "w": 73, "h": 51, "glyph": "dfm_frmmain_btnback3", "margin": 0, "text": "Back", "fontPx": 21, "fontName": "Arial", "fontColor": 0, "bold": true, "underline": false, "layout": "blGlyphTop"}');
    pas.PAT_u.frmMain.btnback3.OnClick = rtl.createCallback(pas.PAT_u.frmMain,"btnback3Click");
    pas.PAT_u.frmMain.tmrMusic = pas["Vcl.ExtCtrls"].TTimer.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.tmrMusic.Name = "tmrMusic";
    pas.Captcha_u.frmcaptcha = pas.Captcha_u.Tfrmcaptcha.$create("Create$1",[null]);
    pas.Captcha_u.frmcaptcha.Name = "frmcaptcha";
    $mod.Init(pas.Captcha_u.frmcaptcha.H,'{"w": 456, "h": 508, "text": "frmcaptcha", "color": 15790320, "fontPx": 11, "fontName": "Tahoma"}');
    pas.Captcha_u.frmcaptcha.OnActivate = rtl.createCallback(pas.Captcha_u.frmcaptcha,"FormActivate");
    pas.Captcha_u.frmcaptcha.OnClose = rtl.createCallback(pas.Captcha_u.frmcaptcha,"FormClose");
    pas.Captcha_u.frmcaptcha.pcCaptcha = pas["Vcl.ComCtrls"].TPageControl.$create("Create$1",[pas.Captcha_u.frmcaptcha]);
    pas.Captcha_u.frmcaptcha.pcCaptcha.Name = "pcCaptcha";
    $mod.Place(pas.Captcha_u.frmcaptcha.pcCaptcha.H,pas.Captcha_u.frmcaptcha.H,'{"x": 0, "y": 0, "w": 456, "h": 508}');
    pas.Captcha_u.frmcaptcha.tsIntro = pas["Vcl.ComCtrls"].TTabSheet.$create("Create$1",[pas.Captcha_u.frmcaptcha]);
    pas.Captcha_u.frmcaptcha.tsIntro.Name = "tsIntro";
    $mod.Place(pas.Captcha_u.frmcaptcha.tsIntro.H,pas.Captcha_u.frmcaptcha.pcCaptcha.H,'{"x": 0, "y": 0, "w": 456, "h": 508}');
    pas.Captcha_u.frmcaptcha.imgcaptchabg = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.Captcha_u.frmcaptcha]);
    pas.Captcha_u.frmcaptcha.imgcaptchabg.Name = "imgcaptchabg";
    $mod.Place(pas.Captcha_u.frmcaptcha.imgcaptchabg.H,pas.Captcha_u.frmcaptcha.tsIntro.H,'{"x": 0, "y": 0, "w": 456, "h": 508, "pic": "dfm_frmcaptcha_imgcaptchabg", "stretch": true}');
    pas.Captcha_u.frmcaptcha.lblChallenge = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.Captcha_u.frmcaptcha]);
    pas.Captcha_u.frmcaptcha.lblChallenge.Name = "lblChallenge";
    $mod.Place(pas.Captcha_u.frmcaptcha.lblChallenge.H,pas.Captcha_u.frmcaptcha.tsIntro.H,'{"x": 15, "y": 40, "w": 425, "h": 137, "wrap": true, "autosize": false, "text": "You now have to face voldemort to Prove that you are a wizard", "fontPx": 29, "fontName": "Viner Hand ITC", "fontColor": 16777215, "bold": true, "underline": false, "center": true}');
    pas.Captcha_u.frmcaptcha.lblexplain = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.Captcha_u.frmcaptcha]);
    pas.Captcha_u.frmcaptcha.lblexplain.Name = "lblexplain";
    $mod.Place(pas.Captcha_u.frmcaptcha.lblexplain.H,pas.Captcha_u.frmcaptcha.tsIntro.H,'{"x": 56, "y": 211, "w": 334, "h": 39, "text": "Tic Tac Toe Wizarding Duel", "fontPx": 24, "fontName": "Viner Hand ITC", "fontColor": 65535, "bold": true, "underline": false}');
    pas.Captcha_u.frmcaptcha.btnCaptcha = pas["Vcl.Buttons"].TBitBtn.$create("Create$1",[pas.Captcha_u.frmcaptcha]);
    pas.Captcha_u.frmcaptcha.btnCaptcha.Name = "btnCaptcha";
    $mod.Place(pas.Captcha_u.frmcaptcha.btnCaptcha.H,pas.Captcha_u.frmcaptcha.tsIntro.H,'{"x": 136, "y": 256, "w": 169, "h": 137, "glyph": "dfm_frmcaptcha_btncaptcha", "margin": 0, "text": "Face Voldemort", "fontPx": 21, "fontName": "Arial", "fontColor": 0, "bold": true, "underline": false, "layout": "blGlyphBottom", "cursor": 1}');
    pas.Captcha_u.frmcaptcha.btnCaptcha.OnClick = rtl.createCallback(pas.Captcha_u.frmcaptcha,"btnCaptchaClick");
    pas.Captcha_u.frmcaptcha.tsCaptcha = pas["Vcl.ComCtrls"].TTabSheet.$create("Create$1",[pas.Captcha_u.frmcaptcha]);
    pas.Captcha_u.frmcaptcha.tsCaptcha.Name = "tsCaptcha";
    $mod.Place(pas.Captcha_u.frmcaptcha.tsCaptcha.H,pas.Captcha_u.frmcaptcha.pcCaptcha.H,'{"x": 0, "y": 0, "w": 456, "h": 508}');
    pas.Captcha_u.frmcaptcha.imgCaptcha = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.Captcha_u.frmcaptcha]);
    pas.Captcha_u.frmcaptcha.imgCaptcha.Name = "imgCaptcha";
    $mod.Place(pas.Captcha_u.frmcaptcha.imgCaptcha.H,pas.Captcha_u.frmcaptcha.tsCaptcha.H,'{"x": 0, "y": 57, "w": 453, "h": 389, "pic": "dfm_frmcaptcha_imgcaptcha", "stretch": true}');
    pas.Captcha_u.frmcaptcha.imgCaptcha.OnMouseEnter = rtl.createCallback(pas.Captcha_u.frmcaptcha,"imgCaptchaMouseEnter");
    pas.Captcha_u.frmcaptcha.img1 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.Captcha_u.frmcaptcha]);
    pas.Captcha_u.frmcaptcha.img1.Name = "img1";
    $mod.Place(pas.Captcha_u.frmcaptcha.img1.H,pas.Captcha_u.frmcaptcha.tsCaptcha.H,'{"x": 3, "y": 57, "w": 118, "h": 106, "stretch": true, "cursor": 1}');
    pas.Captcha_u.frmcaptcha.img1.OnClick = rtl.createCallback(pas.Captcha_u.frmcaptcha,"img1Click");
    pas.Captcha_u.frmcaptcha.img2 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.Captcha_u.frmcaptcha]);
    pas.Captcha_u.frmcaptcha.img2.Name = "img2";
    $mod.Place(pas.Captcha_u.frmcaptcha.img2.H,pas.Captcha_u.frmcaptcha.tsCaptcha.H,'{"x": 167, "y": 56, "w": 110, "h": 107, "stretch": true, "cursor": 1}');
    pas.Captcha_u.frmcaptcha.img2.OnClick = rtl.createCallback(pas.Captcha_u.frmcaptcha,"img2Click");
    pas.Captcha_u.frmcaptcha.img3 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.Captcha_u.frmcaptcha]);
    pas.Captcha_u.frmcaptcha.img3.Name = "img3";
    $mod.Place(pas.Captcha_u.frmcaptcha.img3.H,pas.Captcha_u.frmcaptcha.tsCaptcha.H,'{"x": 323, "y": 59, "w": 123, "h": 104, "stretch": true, "cursor": 1}');
    pas.Captcha_u.frmcaptcha.img3.OnClick = rtl.createCallback(pas.Captcha_u.frmcaptcha,"img3Click");
    pas.Captcha_u.frmcaptcha.img5 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.Captcha_u.frmcaptcha]);
    pas.Captcha_u.frmcaptcha.img5.Name = "img5";
    $mod.Place(pas.Captcha_u.frmcaptcha.img5.H,pas.Captcha_u.frmcaptcha.tsCaptcha.H,'{"x": 167, "y": 194, "w": 109, "h": 111, "stretch": true, "cursor": 1}');
    pas.Captcha_u.frmcaptcha.img5.OnClick = rtl.createCallback(pas.Captcha_u.frmcaptcha,"img5Click");
    pas.Captcha_u.frmcaptcha.img6 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.Captcha_u.frmcaptcha]);
    pas.Captcha_u.frmcaptcha.img6.Name = "img6";
    $mod.Place(pas.Captcha_u.frmcaptcha.img6.H,pas.Captcha_u.frmcaptcha.tsCaptcha.H,'{"x": 323, "y": 194, "w": 123, "h": 110, "stretch": true, "cursor": 1}');
    pas.Captcha_u.frmcaptcha.img6.OnClick = rtl.createCallback(pas.Captcha_u.frmcaptcha,"img6Click");
    pas.Captcha_u.frmcaptcha.img4 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.Captcha_u.frmcaptcha]);
    pas.Captcha_u.frmcaptcha.img4.Name = "img4";
    $mod.Place(pas.Captcha_u.frmcaptcha.img4.H,pas.Captcha_u.frmcaptcha.tsCaptcha.H,'{"x": 3, "y": 196, "w": 118, "h": 109, "stretch": true, "cursor": 1}');
    pas.Captcha_u.frmcaptcha.img4.OnClick = rtl.createCallback(pas.Captcha_u.frmcaptcha,"img4Click");
    pas.Captcha_u.frmcaptcha.img9 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.Captcha_u.frmcaptcha]);
    pas.Captcha_u.frmcaptcha.img9.Name = "img9";
    $mod.Place(pas.Captcha_u.frmcaptcha.img9.H,pas.Captcha_u.frmcaptcha.tsCaptcha.H,'{"x": 322, "y": 334, "w": 123, "h": 107, "stretch": true, "cursor": 1}');
    pas.Captcha_u.frmcaptcha.img9.OnClick = rtl.createCallback(pas.Captcha_u.frmcaptcha,"img9Click");
    pas.Captcha_u.frmcaptcha.img7 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.Captcha_u.frmcaptcha]);
    pas.Captcha_u.frmcaptcha.img7.Name = "img7";
    $mod.Place(pas.Captcha_u.frmcaptcha.img7.H,pas.Captcha_u.frmcaptcha.tsCaptcha.H,'{"x": 4, "y": 335, "w": 117, "h": 107, "stretch": true, "cursor": 1}');
    pas.Captcha_u.frmcaptcha.img7.OnClick = rtl.createCallback(pas.Captcha_u.frmcaptcha,"img7Click");
    pas.Captcha_u.frmcaptcha.img8 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.Captcha_u.frmcaptcha]);
    pas.Captcha_u.frmcaptcha.img8.Name = "img8";
    $mod.Place(pas.Captcha_u.frmcaptcha.img8.H,pas.Captcha_u.frmcaptcha.tsCaptcha.H,'{"x": 167, "y": 335, "w": 111, "h": 107, "stretch": true, "cursor": 1}');
    pas.Captcha_u.frmcaptcha.img8.OnClick = rtl.createCallback(pas.Captcha_u.frmcaptcha,"img8Click");
    pas.Captcha_u.frmcaptcha.pnlVoldemort = pas["Vcl.ExtCtrls"].TPanel.$create("Create$1",[pas.Captcha_u.frmcaptcha]);
    pas.Captcha_u.frmcaptcha.pnlVoldemort.Name = "pnlVoldemort";
    $mod.Place(pas.Captcha_u.frmcaptcha.pnlVoldemort.H,pas.Captcha_u.frmcaptcha.tsCaptcha.H,'{"x": 0, "y": 0, "w": 456, "h": 57, "color": 32768}');
    pas.Captcha_u.frmcaptcha.lblvoldermort = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.Captcha_u.frmcaptcha]);
    pas.Captcha_u.frmcaptcha.lblvoldermort.Name = "lblvoldermort";
    $mod.Place(pas.Captcha_u.frmcaptcha.lblvoldermort.H,pas.Captcha_u.frmcaptcha.pnlVoldemort.H,'{"x": 144, "y": 9, "w": 168, "h": 41, "text": "Voldemort", "fontPx": 35, "fontName": "Arial", "fontColor": 16777215, "bold": true, "underline": false}');
    pas.Captcha_u.frmcaptcha.imgvoldemort = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.Captcha_u.frmcaptcha]);
    pas.Captcha_u.frmcaptcha.imgvoldemort.Name = "imgvoldemort";
    $mod.Place(pas.Captcha_u.frmcaptcha.imgvoldemort.H,pas.Captcha_u.frmcaptcha.pnlVoldemort.H,'{"x": 323, "y": 1, "w": 65, "h": 54, "pic": "dfm_frmcaptcha_imgvoldemort", "stretch": true}');
    pas.Captcha_u.frmcaptcha.btnCont = pas["Vcl.Buttons"].TBitBtn.$create("Create$1",[pas.Captcha_u.frmcaptcha]);
    pas.Captcha_u.frmcaptcha.btnCont.Name = "btnCont";
    $mod.Place(pas.Captcha_u.frmcaptcha.btnCont.H,pas.Captcha_u.frmcaptcha.pnlVoldemort.H,'{"x": 0, "y": 1, "w": 138, "h": 57, "visible": false, "margin": 0, "text": "Retry", "fontPx": 19, "fontName": "Arial", "fontColor": 0, "bold": false, "underline": false, "cursor": 1}');
    pas.Captcha_u.frmcaptcha.btnCont.OnClick = rtl.createCallback(pas.Captcha_u.frmcaptcha,"btnContClick");
    pas.Captcha_u.frmcaptcha.pnlUser = pas["Vcl.ExtCtrls"].TPanel.$create("Create$1",[pas.Captcha_u.frmcaptcha]);
    pas.Captcha_u.frmcaptcha.pnlUser.Name = "pnlUser";
    $mod.Place(pas.Captcha_u.frmcaptcha.pnlUser.H,pas.Captcha_u.frmcaptcha.tsCaptcha.H,'{"x": -4, "y": 445, "w": 458, "h": 57, "color": 16711680}');
    pas.Captcha_u.frmcaptcha.lbluser = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.Captcha_u.frmcaptcha]);
    pas.Captcha_u.frmcaptcha.lbluser.Name = "lbluser";
    $mod.Place(pas.Captcha_u.frmcaptcha.lbluser.H,pas.Captcha_u.frmcaptcha.pnlUser.H,'{"x": 192, "y": 8, "w": 55, "h": 42, "text": "You", "fontPx": 35, "fontName": "Arial Narrow", "fontColor": 16777215, "bold": true, "underline": false}');
    pas.Captcha_u.frmcaptcha.imgUser = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.Captcha_u.frmcaptcha]);
    pas.Captcha_u.frmcaptcha.imgUser.Name = "imgUser";
    $mod.Place(pas.Captcha_u.frmcaptcha.imgUser.H,pas.Captcha_u.frmcaptcha.pnlUser.H,'{"x": 272, "y": 2, "w": 65, "h": 53, "stretch": true, "proportional": true}');
    pas.Loggedin_u.frmloggedin = pas.Loggedin_u.Tfrmloggedin.$create("Create$1",[null]);
    pas.Loggedin_u.frmloggedin.Name = "frmloggedin";
    $mod.Init(pas.Loggedin_u.frmloggedin.H,'{"w": 483, "h": 452, "text": "frmloggedin", "color": 15790320, "fontPx": 11, "fontName": "Tahoma"}');
    pas.Loggedin_u.frmloggedin.OnClose = rtl.createCallback(pas.Loggedin_u.frmloggedin,"FormClose");
    pas.Loggedin_u.frmloggedin.pccontinue = pas["Vcl.ComCtrls"].TPageControl.$create("Create$1",[pas.Loggedin_u.frmloggedin]);
    pas.Loggedin_u.frmloggedin.pccontinue.Name = "pccontinue";
    $mod.Place(pas.Loggedin_u.frmloggedin.pccontinue.H,pas.Loggedin_u.frmloggedin.H,'{"x": 0, "y": 0, "w": 483, "h": 452}');
    pas.Loggedin_u.frmloggedin.tsmail = pas["Vcl.ComCtrls"].TTabSheet.$create("Create$1",[pas.Loggedin_u.frmloggedin]);
    pas.Loggedin_u.frmloggedin.tsmail.Name = "tsmail";
    $mod.Place(pas.Loggedin_u.frmloggedin.tsmail.H,pas.Loggedin_u.frmloggedin.pccontinue.H,'{"x": 0, "y": 0, "w": 483, "h": 452}');
    pas.Loggedin_u.frmloggedin.imgmailbg = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.Loggedin_u.frmloggedin]);
    pas.Loggedin_u.frmloggedin.imgmailbg.Name = "imgmailbg";
    $mod.Place(pas.Loggedin_u.frmloggedin.imgmailbg.H,pas.Loggedin_u.frmloggedin.tsmail.H,'{"x": 0, "y": 0, "w": 483, "h": 452, "pic": "dfm_frmloggedin_imgmailbg", "stretch": true}');
    pas.Loggedin_u.frmloggedin.lbltitle = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.Loggedin_u.frmloggedin]);
    pas.Loggedin_u.frmloggedin.lbltitle.Name = "lbltitle";
    $mod.Place(pas.Loggedin_u.frmloggedin.lbltitle.H,pas.Loggedin_u.frmloggedin.tsmail.H,'{"x": 113, "y": 353, "w": 47, "h": 26, "text": "Title:", "fontPx": 16, "fontName": "Viner Hand ITC", "fontColor": 16777215, "bold": true, "underline": false}');
    pas.Loggedin_u.frmloggedin.lblmail = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.Loggedin_u.frmloggedin]);
    pas.Loggedin_u.frmloggedin.lblmail.Name = "lblmail";
    $mod.Place(pas.Loggedin_u.frmloggedin.lblmail.H,pas.Loggedin_u.frmloggedin.tsmail.H,'{"x": 60, "y": 66, "w": 47, "h": 26, "text": "Mail:", "fontPx": 16, "fontName": "Viner Hand ITC", "fontColor": 16777215, "bold": true, "underline": false}');
    pas.Loggedin_u.frmloggedin.edtTitle = pas["Vcl.StdCtrls"].TEdit.$create("Create$1",[pas.Loggedin_u.frmloggedin]);
    pas.Loggedin_u.frmloggedin.edtTitle.Name = "edtTitle";
    $mod.Place(pas.Loggedin_u.frmloggedin.edtTitle.H,pas.Loggedin_u.frmloggedin.tsmail.H,'{"x": 166, "y": 350, "w": 155, "h": 29, "textHint": "Title", "fontPx": 17, "fontName": "Tahoma", "fontColor": 0, "bold": false, "underline": false}');
    pas.Loggedin_u.frmloggedin.memMail = pas["Vcl.StdCtrls"].TMemo.$create("Create$1",[pas.Loggedin_u.frmloggedin]);
    pas.Loggedin_u.frmloggedin.memMail.Name = "memMail";
    $mod.Place(pas.Loggedin_u.frmloggedin.memMail.H,pas.Loggedin_u.frmloggedin.tsmail.H,'{"x": 113, "y": 0, "w": 252, "h": 164, "fontPx": 16, "fontName": "Viner Hand ITC", "fontColor": 0, "bold": false, "underline": false}');
    pas.Loggedin_u.frmloggedin.btnsendmail = pas["Vcl.Buttons"].TBitBtn.$create("Create$1",[pas.Loggedin_u.frmloggedin]);
    pas.Loggedin_u.frmloggedin.btnsendmail.Name = "btnsendmail";
    $mod.Place(pas.Loggedin_u.frmloggedin.btnsendmail.H,pas.Loggedin_u.frmloggedin.tsmail.H,'{"x": 113, "y": 385, "w": 252, "h": 49, "glyph": "dfm_frmloggedin_btnsendmail", "text": "Send mail", "fontPx": 27, "fontName": "Arial", "fontColor": 0, "bold": true, "underline": false}');
    pas.Loggedin_u.frmloggedin.btnsendmail.OnClick = rtl.createCallback(pas.Loggedin_u.frmloggedin,"btnsendmailClick");
    pas.Loggedin_u.frmloggedin.btnback4 = pas["Vcl.Buttons"].TBitBtn.$create("Create$1",[pas.Loggedin_u.frmloggedin]);
    pas.Loggedin_u.frmloggedin.btnback4.Name = "btnback4";
    $mod.Place(pas.Loggedin_u.frmloggedin.btnback4.H,pas.Loggedin_u.frmloggedin.tsmail.H,'{"x": -4, "y": 385, "w": 75, "h": 69, "glyph": "dfm_frmloggedin_btnback4", "margin": 0, "text": "Back", "fontPx": 19, "fontName": "Arial", "fontColor": 0, "bold": true, "underline": false, "layout": "blGlyphTop"}');
    pas.Loggedin_u.frmloggedin.btnback4.OnClick = rtl.createCallback(pas.Loggedin_u.frmloggedin,"btnback4Click");
    pas.Errormessage_u.frmErrormessage = pas.Errormessage_u.TfrmErrormessage.$create("Create$1",[null]);
    pas.Errormessage_u.frmErrormessage.Name = "frmErrormessage";
    $mod.Init(pas.Errormessage_u.frmErrormessage.H,'{"w": 469, "h": 153, "text": "frmErrormessage", "color": 255, "fontPx": 11, "fontName": "Tahoma"}');
    pas.Errormessage_u.frmErrormessage.btnOK = pas["Vcl.StdCtrls"].TButton.$create("Create$1",[pas.Errormessage_u.frmErrormessage]);
    pas.Errormessage_u.frmErrormessage.btnOK.Name = "btnOK";
    $mod.Place(pas.Errormessage_u.frmErrormessage.btnOK.H,pas.Errormessage_u.frmErrormessage.H,'{"x": 0, "y": 96, "w": 469, "h": 57, "text": "OK", "fontPx": 35, "fontName": "Arial Narrow", "fontColor": 0, "bold": true, "underline": false}');
    pas.Errormessage_u.frmErrormessage.btnOK.OnClick = rtl.createCallback(pas.Errormessage_u.frmErrormessage,"btnOKClick");
    pas.Errormessage_u.frmErrormessage.lblError = pas["Vcl.StdCtrls"].TStaticText.$create("Create$1",[pas.Errormessage_u.frmErrormessage]);
    pas.Errormessage_u.frmErrormessage.lblError.Name = "lblError";
    $mod.Place(pas.Errormessage_u.frmErrormessage.lblError.H,pas.Errormessage_u.frmErrormessage.H,'{"x": 20, "y": 8, "w": 441, "h": 81, "autosize": false, "text": "lblError", "fontPx": 29, "fontName": "Arial Narrow", "fontColor": 0, "bold": false, "underline": false}');
  };
  $mod.$main = function () {
    $mod.Build();
    window.MAIN = pas['PAT_u'].frmMain;
  };
});
