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
    this.Destroy = function () {
    };
    this.Free = function () {
      this.$destroy("Destroy");
    };
    this.AfterConstruction = function () {
    };
    this.BeforeDestruction = function () {
    };
  });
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
      this.FName = "";
      this.FTag = 0;
      this.H = undefined;
      this.Owner = null;
    };
    this.$final = function () {
      this.FList = undefined;
      this.Owner = undefined;
      pas.System.TObject.$final.call(this);
    };
    this.Create$1 = function (AOwner) {
      var n = 0;
      this.Owner = AOwner;
      if (AOwner !== null) {
        n = rtl.length(AOwner.FList);
        AOwner.FList = rtl.arraySetLength(AOwner.FList,null,n + 1);
        AOwner.FList[n] = this;
      };
      return this;
    };
    this.Destroy = function () {
      var i = 0;
      var j = 0;
      this.Gone();
      if (this.Owner !== null) {
        j = 0;
        for (var $l = 0, $end = rtl.length(this.Owner.FList) - 1; $l <= $end; $l++) {
          i = $l;
          if (this.Owner.FList[i] !== this) {
            this.Owner.FList[j] = this.Owner.FList[i];
            j = j + 1;
          };
        };
        this.Owner.FList = rtl.arraySetLength(this.Owner.FList,null,j);
      };
      pas.System.TObject.Destroy.call(this);
    };
    this.Gone = function () {
    };
    this.FindComponent = function (AName) {
      var Result = null;
      var i = 0;
      var a = "";
      var b = "";
      for (var $l = 0, $end = rtl.length(this.FList) - 1; $l <= $end; $l++) {
        i = $l;
        a = this.FList[i].FName;
        b = AName;
        a = a.toLowerCase(); b = b.toLowerCase();
        if (a === b) return this.FList[i];
      };
      Result = null;
      return Result;
    };
  });
  rtl.createClass(this,"TStrings",pas.System.TObject,function () {
    this.$init = function () {
      pas.System.TObject.$init.call(this);
      this.H = undefined;
    };
    this.GetLine = function (i) {
      var Result = "";
      return VCL.lines(this.H)[i];
      return Result;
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
    return VCL.int(s);
    return Result;
  };
  this.UpperCase = function (s) {
    var Result = "";
    return s.toUpperCase();
    return Result;
  };
  this.DateToStr = function (d) {
    var Result = "";
    return VCL.dstr(d);
    return Result;
  };
  this.Now = function () {
    var Result = 0.0;
    return VCL.today();
    return Result;
  };
  this.QuotedStr = function (s) {
    var Result = "";
    return "'" + s.replaceAll("'", "''") + "'";
    return Result;
  };
});
rtl.module("Vcl.Graphics",["System"],function () {
  "use strict";
  var $mod = this;
  this.clRed = 0xFF;
  this.clLime = 0xFF00;
  this.clSilver = 0xC0C0C0;
  this.clWebGold = 0xD7FF;
  this.clWhite = 0xFFFFFF;
  this.TFontStyle = {"0": "fsBold", fsBold: 0, "1": "fsItalic", fsItalic: 1, "2": "fsUnderline", fsUnderline: 2, "3": "fsStrikeOut", fsStrikeOut: 3};
  rtl.createClass(this,"TFont",pas.System.TObject,function () {
    this.$init = function () {
      pas.System.TObject.$init.call(this);
      this.H = undefined;
    };
    this.SetColor = function (v) {
      VCL.set(this.H, 'fontColor', v);
    };
    this.SetSize = function (v) {
      VCL.set(this.H, 'fontPx', Math.round(v * 4 / 3));
    };
    this.SetName = function (v) {
      VCL.set(this.H, 'fontName', v);
    };
    this.SetStyle = function (v) {
      var b = false;
      var i = false;
      var u = false;
      b = $mod.TFontStyle.fsBold in v;
      i = $mod.TFontStyle.fsItalic in v;
      u = $mod.TFontStyle.fsUnderline in v;
      VCL.set(this.H, 'bold', b); VCL.set(this.H, 'italic', i); VCL.set(this.H, 'underline', u);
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
    this.SaveToFile = function (f) {
      VCL.savePic(this.H, this.Key, f);
    };
    this.Assign = function (v) {
      VCL.assignPic(this.H, v ? v.H : null);
    };
  });
});
rtl.module("Vcl.Controls",["System","System.Classes","System.SysUtils","Vcl.Graphics"],function () {
  "use strict";
  var $mod = this;
  rtl.createClass(this,"TControl",pas["System.Classes"].TComponent,function () {
    this.$init = function () {
      pas["System.Classes"].TComponent.$init.call(this);
      this.FParent = null;
      this.Font = null;
      this.OnClick = null;
      this.OnMouseEnter = null;
      this.OnMouseLeave = null;
      this.OnKeyDown = null;
    };
    this.$final = function () {
      this.FParent = undefined;
      this.Font = undefined;
      this.OnClick = undefined;
      this.OnMouseEnter = undefined;
      this.OnMouseLeave = undefined;
      this.OnKeyDown = undefined;
      pas["System.Classes"].TComponent.$final.call(this);
    };
    this.GetI = function (k) {
      var Result = 0;
      return this.H[k] || 0;
      return Result;
    };
    this.GetS = function (k) {
      var Result = "";
      return this.H[k] || '';
      return Result;
    };
    this.GetB = function (k) {
      var Result = false;
      return this.H[k] !== false;
      return Result;
    };
    this.Put = function (k, v) {
      VCL.set(this.H, k, v);
    };
    this.SetLeft = function (v) {
      this.Put("x",v);
    };
    this.SetTop = function (v) {
      this.Put("y",v);
    };
    this.GetHeight = function () {
      var Result = 0;
      Result = this.GetI("h");
      return Result;
    };
    this.SetHeight = function (v) {
      this.Put("h",v);
    };
    this.SetWidth = function (v) {
      this.Put("w",v);
    };
    this.GetEnabled = function () {
      var Result = false;
      Result = this.GetB("enabled");
      return Result;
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
    this.SetParent = function (v) {
      this.FParent = v;
      VCL.parent(this.H, v.H);
    };
    this.SetAutoSize = function (v) {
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
    this.Gone = function () {
      VCL.remove(this.H);
    };
    this.SetFocus = function () {
      VCL.focus(this.H);
    };
  });
});
rtl.module("Vcl.Forms",["System","System.Classes","Vcl.Controls"],function () {
  "use strict";
  var $mod = this;
  this.TCloseAction = {"0": "caNone", caNone: 0, "1": "caHide", caHide: 1, "2": "caFree", caFree: 2, "3": "caMinimize", caMinimize: 3};
  rtl.createClass(this,"TConstraints",pas.System.TObject,function () {
  });
  rtl.createClass(this,"TScrollInfo",pas.System.TObject,function () {
    this.$init = function () {
      pas.System.TObject.$init.call(this);
      this.H = undefined;
    };
    this.SetP = function (v) {
      this.H.el.scrollTop = v;
    };
    this.GetR = function () {
      var Result = 0;
      return this.H.range || this.H.el.scrollHeight;
      return Result;
    };
    this.SetR = function (v) {
      this.H.range = v;
    };
  });
  rtl.createClass(this,"TScrollBox",pas["Vcl.Controls"].TControl,function () {
    this.$init = function () {
      pas["Vcl.Controls"].TControl.$init.call(this);
      this.VertScrollBar = null;
    };
    this.$final = function () {
      this.VertScrollBar = undefined;
      pas["Vcl.Controls"].TControl.$final.call(this);
    };
    this.Kind = function () {
      var Result = "";
      Result = "scroll";
      return Result;
    };
    this.Create$1 = function (AOwner) {
      pas["Vcl.Controls"].TControl.Create$1.call(this,AOwner);
      this.VertScrollBar = $mod.TScrollInfo.$create("Create");
      this.VertScrollBar.H = this.H;
      return this;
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
  });
  this.Application = null;
  $mod.$init = function () {
    $mod.Application = $mod.TApplication.$create("Create");
  };
});
rtl.module("Vcl.Dialogs",["System","System.Classes"],function () {
  "use strict";
  var $mod = this;
  this.TMsgDlgType = {"0": "mtWarning", mtWarning: 0, "1": "mtError", mtError: 1, "2": "mtInformation", mtInformation: 2, "3": "mtConfirmation", mtConfirmation: 3, "4": "mtCustom", mtCustom: 4};
  this.TMsgDlgBtn = {"0": "mbYes", mbYes: 0, "1": "mbNo", mbNo: 1, "2": "mbOK", mbOK: 2, "3": "mbCancel", mbCancel: 3};
  rtl.createClass(this,"TOpenDialog",pas["System.Classes"].TComponent,function () {
    this.$init = function () {
      pas["System.Classes"].TComponent.$init.call(this);
      this.FFile = "";
    };
    this.Execute = function () {
      var Result = false;
      return VCL.pickPicture(this);
      return Result;
    };
  });
  this.mrYes = 6;
  this.mrNo = 7;
  this.MessageDlg = function (Msg, DlgType, Buttons, HelpCtx) {
    var Result = 0;
    return VCL.confirm(Msg);
    return Result;
  };
  this.ShowMessage = function (Msg) {
    return VCL.message(Msg);
  };
  this.InputBox = function (Caption, Prompt, Default) {
    var Result = "";
    return VCL.input(Caption, Prompt, Default);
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
      if (v === null) {
        VCL.set(this.H, 'pic', '')}
       else this.FPicture.Assign(v);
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
    this.$init = function () {
      pas["Vcl.Controls"].TControl.$init.call(this);
      this.Items = null;
    };
    this.$final = function () {
      this.Items = undefined;
      pas["Vcl.Controls"].TControl.$final.call(this);
    };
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
    this.Create$1 = function (AOwner) {
      pas["Vcl.Controls"].TControl.Create$1.call(this,AOwner);
      this.Items = pas["System.Classes"].TStrings.$create("Create");
      this.Items.H = this.H;
      return this;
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
  rtl.createClass(this,"TEdit",pas["Vcl.Controls"].TControl,function () {
    this.$init = function () {
      pas["Vcl.Controls"].TControl.$init.call(this);
      this.OnChange = null;
    };
    this.$final = function () {
      this.OnChange = undefined;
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
    this.GetSelStart = function () {
      var Result = 0;
      return this.H.input.selectionStart === null ? this.H.input.value.length : this.H.input.selectionStart;
      return Result;
    };
    this.SetReadOnly = function (v) {
      this.H.input.readOnly = v;
    };
    this.Kind = function () {
      var Result = "";
      Result = "edit";
      return Result;
    };
    this.Clear = function () {
      this.SetText("");
    };
  });
  rtl.createClass(this,"TComboBox",pas["Vcl.Controls"].TControl,function () {
    this.$init = function () {
      pas["Vcl.Controls"].TControl.$init.call(this);
      this.Items = null;
    };
    this.$final = function () {
      this.Items = undefined;
      pas["Vcl.Controls"].TControl.$final.call(this);
    };
    this.GetIdx = function () {
      var Result = 0;
      return this.H.input.selectedIndex;
      return Result;
    };
    this.SetIdx = function (v) {
      this.H.input.selectedIndex = v;
    };
    this.GetText = function () {
      var Result = "";
      var s = this.H.input; return s.selectedIndex < 0 ? '' : s.options[s.selectedIndex].text;
      return Result;
    };
    this.Kind = function () {
      var Result = "";
      Result = "combo";
      return Result;
    };
    this.Create$1 = function (AOwner) {
      pas["Vcl.Controls"].TControl.Create$1.call(this,AOwner);
      this.Items = pas["System.Classes"].TStrings.$create("Create");
      this.Items.H = this.H;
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
  rtl.createClass(this,"TDatePicker",this.TDateTimePicker,function () {
  });
});
rtl.module("Vcl.ExtDlgs",["System","System.Classes","Vcl.Dialogs"],function () {
  "use strict";
  var $mod = this;
  rtl.createClass(this,"TOpenPictureDialog",pas["Vcl.Dialogs"].TOpenDialog,function () {
  });
});
rtl.module("Vcl.Samples.Spin",["System","System.Classes","Vcl.Controls"],function () {
  "use strict";
  var $mod = this;
  rtl.createClass(this,"TSpinEdit",pas["Vcl.Controls"].TControl,function () {
    this.GetV = function () {
      var Result = 0;
      return VCL.int(this.H.input.value || '0');
      return Result;
    };
    this.SetV = function (v) {
      this.H.input.value = v;
    };
    this.Kind = function () {
      var Result = "";
      Result = "spin";
      return Result;
    };
  });
});
rtl.module("Data.DB",["System","System.Classes","System.SysUtils"],function () {
  "use strict";
  var $mod = this;
  this.TLocateOption = {"0": "loCaseInsensitive", loCaseInsensitive: 0, "1": "loPartialKey", loPartialKey: 1};
  rtl.createClass(this,"TDataSet",pas["System.Classes"].TComponent,function () {
    this.GetEof = function () {
      var Result = false;
      return this.D.eof;
      return Result;
    };
    this.SetActive = function (v) {
      DB.setActive(this.D, v);
    };
    this.SetSort = function (v) {
      DB.sort(this.D, v);
    };
    this.SetFilter = function (v) {
      DB.filter(this.D, v);
    };
    this.SetFiltered = function (v) {
      DB.filtered(this.D, v);
    };
    this.GetStr = function (n) {
      var Result = "";
      return DB.asString(this.D, n);
      return Result;
    };
    this.GetInt = function (n) {
      var Result = 0;
      return Math.round(Number(DB.get(this.D, n)) || 0);
      return Result;
    };
    this.GetDt = function (n) {
      var Result = 0.0;
      return Number(DB.get(this.D, n)) || 0;
      return Result;
    };
    this.GetValue = function (n) {
      var Result = undefined;
      return DB.get(this.D, n);
      return Result;
    };
    this.SetValue = function (n, v) {
      DB.put(this.D, n, v);
    };
    this.Create$1 = function (AOwner) {
      pas["System.Classes"].TComponent.Create$1.call(this,AOwner);
      this.D = DB.dataset(this);
      return this;
    };
    this.First = function () {
      DB.move(this.D, 'first');
    };
    this.Last = function () {
      DB.move(this.D, 'last');
    };
    this.Next = function () {
      DB.move(this.D, 'next');
    };
    this.Prior = function () {
      DB.move(this.D, 'prior');
    };
    this.Edit = function () {
      DB.edit(this.D);
    };
    this.Append = function () {
      DB.append(this.D);
    };
    this.Post = function () {
      DB.post(this.D);
    };
    this.Locate = function (Fields, Value, Options) {
      var Result = false;
      var ci = false;
      var pk = false;
      ci = $mod.TLocateOption.loCaseInsensitive in Options;
      pk = $mod.TLocateOption.loPartialKey in Options;
      return DB.locate(this.D, Fields, Value, ci, pk);
      return Result;
    };
  });
  rtl.createClass(this,"TDataSource",pas["System.Classes"].TComponent,function () {
    this.$init = function () {
      pas["System.Classes"].TComponent.$init.call(this);
      this.DataSet = null;
    };
    this.$final = function () {
      this.DataSet = undefined;
      pas["System.Classes"].TComponent.$final.call(this);
    };
  });
});
rtl.module("Vcl.DBGrids",["System","System.Classes","Vcl.Controls","Data.DB"],function () {
  "use strict";
  var $mod = this;
  rtl.createClass(this,"TDBGrid",pas["Vcl.Controls"].TControl,function () {
    this.$init = function () {
      pas["Vcl.Controls"].TControl.$init.call(this);
      this.FSource = null;
    };
    this.$final = function () {
      this.FSource = undefined;
      pas["Vcl.Controls"].TControl.$final.call(this);
    };
    this.SetSource = function (v) {
      this.FSource = v;
      DB.grid(this.H, v.DataSet.D);
    };
    this.Kind = function () {
      var Result = "";
      Result = "grid";
      return Result;
    };
  });
});
rtl.module("Data.Win.ADODB",["System","System.Classes","System.SysUtils","Data.DB"],function () {
  "use strict";
  var $mod = this;
  rtl.createClass(this,"TADOTable",pas["Data.DB"].TDataSet,function () {
    this.$init = function () {
      pas["Data.DB"].TDataSet.$init.call(this);
      this.FTable = "";
    };
    this.SetTable = function (v) {
      this.FTable = v;
      DB.table(this.D, v);
    };
  });
});
rtl.module("Winapi.Windows",["System"],function () {
  "use strict";
  var $mod = this;
  this.vk_Return = 13;
});
rtl.module("System.Variants",["System"],function () {
  "use strict";
  var $mod = this;
  this.Null = function () {
    var Result = undefined;
    return null;
    return Result;
  };
});
rtl.module("Templates_u",["System","Winapi.Windows","System.SysUtils","System.Variants","System.Classes","Vcl.Graphics","Vcl.Controls","Vcl.Forms","Vcl.Dialogs","Vcl.ExtCtrls","Vcl.StdCtrls"],function () {
  "use strict";
  var $mod = this;
  rtl.createClass(this,"Tfrmtemplates",pas["Vcl.Forms"].TForm,function () {
    this.$init = function () {
      pas["Vcl.Forms"].TForm.$init.call(this);
      this.imgBG1 = null;
      this.lblSelect1 = null;
      this.lblSelect2 = null;
      this.lblSelect3 = null;
    };
    this.$final = function () {
      this.imgBG1 = undefined;
      this.lblSelect1 = undefined;
      this.lblSelect2 = undefined;
      this.lblSelect3 = undefined;
      pas["Vcl.Forms"].TForm.$final.call(this);
    };
    this.lblSelect1Click = function (Sender) {
      $mod.frmtemplates.Close();
      var $with = pas.Pat_u.frmmain;
      $with.imgctPreviewBG.FPicture.LoadFromFile("TournamentTemplatebg2.png");
      $with.lblCTpreviewName.Font.SetColor(12632256);
      $with.lblCTpreviewName.Font.SetColor(0x80FF);
      $with.lblCTpreviewTime.Font.SetColor(0x80FF);
      $with.lblCTpreviewlocation.Font.SetColor(0x80FF);
      $with.lblCTpreviewVariant.Font.SetColor(0x80FF);
      $with.lblCTpreviewdate.Font.SetColor(0x80FF);
      pas.Pat_u.cChosenTemplate = "2";
    };
    this.lblSelect2Click = function (Sender) {
      $mod.frmtemplates.Close();
      var $with = pas.Pat_u.frmmain;
      $with.imgctPreviewBG.FPicture.LoadFromFile("TournamentTemplatebg1.png");
      $with.lblCTpreviewName.Font.SetColor(12632256);
      $with.lblCTpreviewTime.Font.SetColor(12632256);
      $with.lblCTpreviewlocation.Font.SetColor(12632256);
      $with.lblCTpreviewVariant.Font.SetColor(12632256);
      $with.lblCTpreviewdate.Font.SetColor(12632256);
      pas.Pat_u.cChosenTemplate = "1";
    };
    this.lblSelect3Click = function (Sender) {
      $mod.frmtemplates.Close();
      var $with = pas.Pat_u.frmmain;
      $with.imgctPreviewBG.FPicture.LoadFromFile("TournamentTemplatebg3.png");
      $with.lblCTpreviewName.Font.SetColor(0xD3060D);
      $with.lblCTpreviewTime.Font.SetColor(0xD3060D);
      $with.lblCTpreviewlocation.Font.SetColor(0xD3060D);
      $with.lblCTpreviewVariant.Font.SetColor(0xD3060D);
      $with.lblCTpreviewdate.Font.SetColor(0xD3060D);
      pas.Pat_u.cChosenTemplate = "3";
    };
  });
  this.frmtemplates = null;
},["Pat_u"]);
rtl.module("choosetimecontrol_u",["System","Winapi.Windows","System.SysUtils","System.Variants","System.Classes","Vcl.Graphics","Vcl.Controls","Vcl.Forms","Vcl.Dialogs","Vcl.StdCtrls","Vcl.ExtCtrls","Vcl.Samples.Spin"],function () {
  "use strict";
  var $mod = this;
  rtl.createClass(this,"TfrmChooseTimeControl",pas["Vcl.Forms"].TForm,function () {
    this.$init = function () {
      pas["Vcl.Forms"].TForm.$init.call(this);
      this.sedInitialTime = null;
      this.imgBG1 = null;
      this.sedIncrement = null;
      this.lblMinutes = null;
      this.lblSeconds = null;
      this.btnSelectTime = null;
    };
    this.$final = function () {
      this.sedInitialTime = undefined;
      this.imgBG1 = undefined;
      this.sedIncrement = undefined;
      this.lblMinutes = undefined;
      this.lblSeconds = undefined;
      this.btnSelectTime = undefined;
      pas["Vcl.Forms"].TForm.$final.call(this);
    };
    this.btnSelectTimeClick = function (Sender) {
      $mod.frmChooseTimeControl.Close();
    };
    this.FormClose = function (Sender, Action) {
      var sInitialTime = "";
      var sIncrement = "";
      sInitialTime = pas["System.SysUtils"].IntToStr(this.sedInitialTime.GetV());
      sIncrement = pas["System.SysUtils"].IntToStr(this.sedIncrement.GetV());
      pas.Pat_u.frmmain.lblCTpreviewTime.SetCaption(sInitialTime + " + " + sIncrement);
      pas.Pat_u.frmmain.lblctinitialtime.SetCaption(sInitialTime);
      pas.Pat_u.frmmain.lblctIncrement.SetCaption(sIncrement);
    };
  });
  this.frmChooseTimeControl = null;
},["Pat_u"]);
rtl.module("TourPassword_u",["System","Winapi.Windows","System.SysUtils","System.Variants","System.Classes","Vcl.Graphics","Vcl.Controls","Vcl.Forms","Vcl.Dialogs","Vcl.ExtCtrls","Vcl.StdCtrls"],function () {
  "use strict";
  var $mod = this;
  rtl.createClass(this,"TfrmTourPassword",pas["Vcl.Forms"].TForm,function () {
    this.$init = function () {
      pas["Vcl.Forms"].TForm.$init.call(this);
      this.imgBG1 = null;
      this.edtTourPassword = null;
      this.btnTourAddPass = null;
      this.btnTourNopasss = null;
    };
    this.$final = function () {
      this.imgBG1 = undefined;
      this.edtTourPassword = undefined;
      this.btnTourAddPass = undefined;
      this.btnTourNopasss = undefined;
      pas["Vcl.Forms"].TForm.$final.call(this);
    };
    this.btnTourAddPassClick = function (Sender) {
      pas.Pat_u.frmmain.lblctTourPassword.SetCaption(this.edtTourPassword.GetText());
      $mod.frmTourPassword.Close();
    };
    this.btnTourNopasssClick = function (Sender) {
      pas.Pat_u.frmmain.lblctTourPassword.SetCaption("");
      $mod.frmTourPassword.Close();
    };
    this.edtTourPasswordChange = function (Sender) {
      var iposition = 0;
      var sword = "";
      sword = pas.System.Copy(rtl.as(Sender,pas["Vcl.StdCtrls"].TEdit).GetText(),1,20);
      iposition = rtl.as(Sender,pas["Vcl.StdCtrls"].TEdit).GetSelStart();
      if (!(sword.charCodeAt(iposition - 1) in rtl.createSet(null,97,122,null,65,90,95,45,64,42,null,48,57))) {
        pas.System.Delete({get: function () {
            return sword;
          }, set: function (v) {
            sword = v;
          }},iposition,1);
        rtl.as(Sender,pas["Vcl.StdCtrls"].TEdit).SetText(sword);
        rtl.as(Sender,pas["Vcl.StdCtrls"].TEdit).SetSelStart(iposition - 1);
      };
    };
  });
  this.frmTourPassword = null;
},["Pat_u"]);
rtl.module("TournamentSort_u",["System","Winapi.Windows","System.SysUtils","System.Variants","System.Classes","Vcl.Graphics","Vcl.Controls","Vcl.Forms","Vcl.Dialogs","Vcl.ExtCtrls","Vcl.StdCtrls"],function () {
  "use strict";
  var $mod = this;
  rtl.createClass(this,"TfrmTournamentSort",pas["Vcl.Forms"].TForm,function () {
    this.$init = function () {
      pas["Vcl.Forms"].TForm.$init.call(this);
      this.rgpTournamentType = null;
      this.rgpTournamentAscDesc = null;
      this.rgpTournamentPublic = null;
      this.btnSort = null;
    };
    this.$final = function () {
      this.rgpTournamentType = undefined;
      this.rgpTournamentAscDesc = undefined;
      this.rgpTournamentPublic = undefined;
      this.btnSort = undefined;
      pas["Vcl.Forms"].TForm.$final.call(this);
    };
    this.btnSortClick = async function (Sender) {
      pas.Pat_u.iUTPrivate = this.rgpTournamentPublic.GetIdx();
      pas.Pat_u.iUTSortBy = this.rgpTournamentType.GetIdx();
      pas.Pat_u.iUTAscDesc = this.rgpTournamentAscDesc.GetIdx();
      (await pas.Pat_u.frmmain.btnUTSort.OnClick(pas.Pat_u.frmmain.btnUTSort));
      $mod.frmTournamentSort.Close();
    };
  });
  this.frmTournamentSort = null;
},["Pat_u"]);
rtl.module("Vcl.WinXPickers",["System","Vcl.ComCtrls"],function () {
  "use strict";
  var $mod = this;
});
rtl.module("AboutPage_u",["System","Winapi.Windows","System.SysUtils","System.Variants","System.Classes","Vcl.Graphics","Vcl.Controls","Vcl.Forms","Vcl.Dialogs","Vcl.ExtCtrls","Vcl.StdCtrls"],function () {
  "use strict";
  var $mod = this;
  rtl.createClass(this,"Tfrmaboutpage",pas["Vcl.Forms"].TForm,function () {
    this.$init = function () {
      pas["Vcl.Forms"].TForm.$init.call(this);
      this.imgBG1 = null;
      this.imgBack1 = null;
      this.lblAboutPage = null;
      this.lblAbout = null;
    };
    this.$final = function () {
      this.imgBG1 = undefined;
      this.imgBack1 = undefined;
      this.lblAboutPage = undefined;
      this.lblAbout = undefined;
      pas["Vcl.Forms"].TForm.$final.call(this);
    };
    this.imgBack1Click = function (Sender) {
      $mod.frmaboutpage.Close();
    };
  });
  this.frmaboutpage = null;
});
rtl.module("ContactUs_u",["System","Winapi.Windows","System.SysUtils","System.Variants","System.Classes","Vcl.Graphics","Vcl.Controls","Vcl.Forms","Vcl.Dialogs","Vcl.StdCtrls","Vcl.ExtCtrls"],function () {
  "use strict";
  var $mod = this;
  rtl.createClass(this,"TfrmContactUs",pas["Vcl.Forms"].TForm,function () {
    this.$init = function () {
      pas["Vcl.Forms"].TForm.$init.call(this);
      this.imgBG1 = null;
      this.imgBack1 = null;
      this.lblPhone = null;
      this.lblContact = null;
      this.lblEmail = null;
    };
    this.$final = function () {
      this.imgBG1 = undefined;
      this.imgBack1 = undefined;
      this.lblPhone = undefined;
      this.lblContact = undefined;
      this.lblEmail = undefined;
      pas["Vcl.Forms"].TForm.$final.call(this);
    };
    this.imgBack1Click = function (Sender) {
      $mod.frmContactUs.Close();
    };
  });
  this.frmContactUs = null;
});
rtl.module("Pat_u",["System","Winapi.Windows","System.SysUtils","System.Variants","System.Classes","Vcl.Graphics","Vcl.Controls","Vcl.Forms","Vcl.Dialogs","Vcl.ExtCtrls","Vcl.ComCtrls","Vcl.StdCtrls","Templates_u","Vcl.Samples.Spin","Vcl.Buttons","choosetimecontrol_u","Data.DB","TourPassword_u","Data.Win.ADODB","Vcl.DBGrids","Vcl.ExtDlgs","TournamentSort_u","Vcl.WinXPickers"],function () {
  "use strict";
  var $mod = this;
  rtl.createClass(this,"Tfrmmain",pas["Vcl.Forms"].TForm,function () {
    this.$init = function () {
      pas["Vcl.Forms"].TForm.$init.call(this);
      this.tsHello = null;
      this.imgBG1 = null;
      this.lblHello1 = null;
      this.lblHello2 = null;
      this.tsSignUp = null;
      this.imgBG2 = null;
      this.edtSUFirstName = null;
      this.edtSULastName = null;
      this.edtSUUsername = null;
      this.edtSUPassword = null;
      this.edtSUConfPassword = null;
      this.edtSUOtbRating = null;
      this.lblSUContinue = null;
      this.tsUserType = null;
      this.imgBG3 = null;
      this.lblRegister = null;
      this.pnlUserType = null;
      this.rgpUserType = null;
      this.tsLogin = null;
      this.imgBG4 = null;
      this.edtLIUsername = null;
      this.edtLIPassword = null;
      this.lblLI = null;
      this.btnLINoAccount = null;
      this.pcmain = null;
      this.tsWelcome = null;
      this.imgBG5 = null;
      this.lblWCContactUs = null;
      this.lblWCAbout = null;
      this.lblWCViewTournaments = null;
      this.lblWCUser = null;
      this.tsCreateTournament = null;
      this.imgBG7 = null;
      this.scrlbxCT = null;
      this.pnlCTScrollBox1 = null;
      this.imgBG6 = null;
      this.imgctPreviewBG = null;
      this.edtCTTournamentName = null;
      this.edtCTTournamentVariant = null;
      this.edtCTtournamentLocation = null;
      this.btnCTAddDescription = null;
      this.btnCTAddLogo = null;
      this.lblCTCreateTournament = null;
      this.pnlCTScrollbox2 = null;
      this.cbxCTMaxPlayers = null;
      this.lblCTMaxPlayers = null;
      this.btnCTChooseTemplate = null;
      this.lblHelloLI = null;
      this.lblHelloSU = null;
      this.lblCTpreviewName = null;
      this.lblCTpreviewTime = null;
      this.lblCTpreviewVariant = null;
      this.lblCTpreviewlocation = null;
      this.lblCTpreviewdate = null;
      this.tsUpcomingTournaments = null;
      this.imgBG18 = null;
      this.scrlbxUpcomingTournaments = null;
      this.imgBG20 = null;
      this.lblUTTourName1 = null;
      this.lblUTTourName2 = null;
      this.lblUTTourName3 = null;
      this.lblUTDate1 = null;
      this.lblUTPlayercount1 = null;
      this.lblUTDate2 = null;
      this.lblUTPlayercount2 = null;
      this.lblUTDate3 = null;
      this.lblUTPlayerCount3 = null;
      this.lblUTPlayercountbracket1 = null;
      this.lblUTPlayercountbracket2 = null;
      this.lblUTPlayercountbracket3 = null;
      this.lblUTView1 = null;
      this.lblUTView2 = null;
      this.lblUTView3 = null;
      this.tsTournamentList = null;
      this.imgBG17 = null;
      this.btnCTTimeControl = null;
      this.btnVTPlayersList = null;
      this.imgBG19 = null;
      this.lblUTSort = null;
      this.lblWCMyProfile = null;
      this.ADOMain = null;
      this.DataSource1 = null;
      this.tsDatabasesPage = null;
      this.imgBG8 = null;
      this.imgDBRoleRequests = null;
      this.tsRoleRequests = null;
      this.imgBG9 = null;
      this.btnRPAccept = null;
      this.btnRPDeny = null;
      this.lblRPRequestedRole = null;
      this.lblRPUsername = null;
      this.lblRPNameSurname = null;
      this.lblRPRating = null;
      this.imgDBViewTournaments = null;
      this.imgDBViewPlayerbase = null;
      this.tsPlayerbase = null;
      this.imgBG10 = null;
      this.dbgrd1 = null;
      this.btnPBFirst = null;
      this.btnPBLast = null;
      this.btnPBPrior = null;
      this.btnPBNext = null;
      this.imgBack3 = null;
      this.imgBack1 = null;
      this.imgBack14 = null;
      this.imgBack12 = null;
      this.imgBack9 = null;
      this.imgBack4 = null;
      this.imgback2 = null;
      this.imgBack6 = null;
      this.imgBack10 = null;
      this.lblAlreadyHaveAccount = null;
      this.btnAlreadyHaveAccount = null;
      this.tsOrganiserOptions = null;
      this.imgBG11 = null;
      this.imgBack5 = null;
      this.lblCT = null;
      this.lblViewCT = null;
      this.lblViewPT = null;
      this.dlgOpenPic1 = null;
      this.imgCTBanner = null;
      this.lblctTourPassword = null;
      this.lblctinitialtime = null;
      this.lblctIncrement = null;
      this.imgUTBanner1 = null;
      this.imgUTBanner2 = null;
      this.imgUTBanner3 = null;
      this.imgUTNext = null;
      this.imgUTLast = null;
      this.imgUTPrior = null;
      this.imgUTFirst = null;
      this.lblUTPassword1 = null;
      this.lblUTPassword2 = null;
      this.lblUTPassword3 = null;
      this.btnUTSort = null;
      this.imgVTBG = null;
      this.lblVTDate = null;
      this.lblVTLocation = null;
      this.lblVTName = null;
      this.lblVTTimeControl = null;
      this.lblVTVariant = null;
      this.imgVTBanner = null;
      this.edtVTPlayer1 = null;
      this.edtVTPlayer2 = null;
      this.edtVTPlayer4 = null;
      this.edtVTPlayer3 = null;
      this.edtVTPlayer6 = null;
      this.edtVTPlayer5 = null;
      this.edtVTPlayer8 = null;
      this.edtVTPlayer7 = null;
      this.lblVTNumber1 = null;
      this.lblVTNumber2 = null;
      this.lblVTNumber4 = null;
      this.lblVTNumber3 = null;
      this.lblVTNumber6 = null;
      this.lblVTNumber5 = null;
      this.lblVTNumber8 = null;
      this.lblVTNumber7 = null;
      this.lblVTRating1 = null;
      this.lblVTRating2 = null;
      this.lblVTRating3 = null;
      this.lblVTRating4 = null;
      this.lblVTRating5 = null;
      this.lblVTRating6 = null;
      this.lblVTRating7 = null;
      this.lblVTRating8 = null;
      this.tsResults8 = null;
      this.imgBG13 = null;
      this.edtTBS1P1 = null;
      this.edtTBS1P2 = null;
      this.edtTBS1P3 = null;
      this.edtTBS1P4 = null;
      this.edtTBS2P1 = null;
      this.edtTBS2P2 = null;
      this.edtTBWinner = null;
      this.edtTBS1P5 = null;
      this.edtTBS1P6 = null;
      this.edtTBS1P7 = null;
      this.edtTBS1P8 = null;
      this.edtTBS2P3 = null;
      this.edtTBS2P4 = null;
      this.edtTBS3P1 = null;
      this.edtTBS3P2 = null;
      this.btnTBWinS1P1 = null;
      this.btnTBWinS1P2 = null;
      this.btnTBWinS1P3 = null;
      this.btnTBWinS1P4 = null;
      this.btnTBWinS1P5 = null;
      this.btnTBWinS1P6 = null;
      this.btnTBWinS1P7 = null;
      this.btnTBWinS1P8 = null;
      this.btnTBWinS2P1 = null;
      this.btnTBWinS2P2 = null;
      this.btnTBWinS2P3 = null;
      this.btnTBWinS2P4 = null;
      this.btnTBWinS3P1 = null;
      this.btnTBWinS3P2 = null;
      this.btnTBResults = null;
      this.tsResults4 = null;
      this.imgBG12 = null;
      this.btnTB4WinS1P1 = null;
      this.btnTB4WinS1P2 = null;
      this.btnTB4WinS1P3 = null;
      this.btnTB4WinS1P4 = null;
      this.btnTB4WinS2P1 = null;
      this.btnTB4WinS2P2 = null;
      this.edtTB4WinS1P1 = null;
      this.edtTB4WinS1P2 = null;
      this.edtTB4WinS1P4 = null;
      this.edtTB4WinS1P3 = null;
      this.edtTB4WinS2P1 = null;
      this.edtTB4WinS2P2 = null;
      this.edtTB4Winner = null;
      this.btnTB4Results = null;
      this.imgBack7 = null;
      this.imgBack8 = null;
      this.lblVTPlayers = null;
      this.tsViewPastTournaments = null;
      this.imgBG14 = null;
      this.imgBack15 = null;
      this.scrlbxPastTournament = null;
      this.lblPTView = null;
      this.imgPTBG = null;
      this.tsUserProfile = null;
      this.imgBG15 = null;
      this.edtMPUsername = null;
      this.edtMPFirstName = null;
      this.edtMPLastName = null;
      this.edtMPRating = null;
      this.btnMP = null;
      this.imgBack13 = null;
      this.btn7 = null;
      this.tsTournamentsDB = null;
      this.dbgrdTDB = null;
      this.imgBG16 = null;
      this.pnlPnlTDSearch = null;
      this.btnTDSearch = null;
      this.edtTDBSearch = null;
      this.btnTDFilter = null;
      this.btnTDFirst = null;
      this.btnTDPrior = null;
      this.btnTDNext = null;
      this.btnTDLast = null;
      this.btnTDBSort = null;
      this.pnlTDFilter = null;
      this.rgpFilterTDB = null;
      this.pnlTDSort = null;
      this.rgpSortTDB = null;
      this.imgBack11 = null;
      this.btnSUShow1 = null;
      this.btnSUShow2 = null;
      this.btnLIShow = null;
      this.dtpCTTournamentDate = null;
      this.BtnCancelRequest = null;
    };
    this.$final = function () {
      this.tsHello = undefined;
      this.imgBG1 = undefined;
      this.lblHello1 = undefined;
      this.lblHello2 = undefined;
      this.tsSignUp = undefined;
      this.imgBG2 = undefined;
      this.edtSUFirstName = undefined;
      this.edtSULastName = undefined;
      this.edtSUUsername = undefined;
      this.edtSUPassword = undefined;
      this.edtSUConfPassword = undefined;
      this.edtSUOtbRating = undefined;
      this.lblSUContinue = undefined;
      this.tsUserType = undefined;
      this.imgBG3 = undefined;
      this.lblRegister = undefined;
      this.pnlUserType = undefined;
      this.rgpUserType = undefined;
      this.tsLogin = undefined;
      this.imgBG4 = undefined;
      this.edtLIUsername = undefined;
      this.edtLIPassword = undefined;
      this.lblLI = undefined;
      this.btnLINoAccount = undefined;
      this.pcmain = undefined;
      this.tsWelcome = undefined;
      this.imgBG5 = undefined;
      this.lblWCContactUs = undefined;
      this.lblWCAbout = undefined;
      this.lblWCViewTournaments = undefined;
      this.lblWCUser = undefined;
      this.tsCreateTournament = undefined;
      this.imgBG7 = undefined;
      this.scrlbxCT = undefined;
      this.pnlCTScrollBox1 = undefined;
      this.imgBG6 = undefined;
      this.imgctPreviewBG = undefined;
      this.edtCTTournamentName = undefined;
      this.edtCTTournamentVariant = undefined;
      this.edtCTtournamentLocation = undefined;
      this.btnCTAddDescription = undefined;
      this.btnCTAddLogo = undefined;
      this.lblCTCreateTournament = undefined;
      this.pnlCTScrollbox2 = undefined;
      this.cbxCTMaxPlayers = undefined;
      this.lblCTMaxPlayers = undefined;
      this.btnCTChooseTemplate = undefined;
      this.lblHelloLI = undefined;
      this.lblHelloSU = undefined;
      this.lblCTpreviewName = undefined;
      this.lblCTpreviewTime = undefined;
      this.lblCTpreviewVariant = undefined;
      this.lblCTpreviewlocation = undefined;
      this.lblCTpreviewdate = undefined;
      this.tsUpcomingTournaments = undefined;
      this.imgBG18 = undefined;
      this.scrlbxUpcomingTournaments = undefined;
      this.imgBG20 = undefined;
      this.lblUTTourName1 = undefined;
      this.lblUTTourName2 = undefined;
      this.lblUTTourName3 = undefined;
      this.lblUTDate1 = undefined;
      this.lblUTPlayercount1 = undefined;
      this.lblUTDate2 = undefined;
      this.lblUTPlayercount2 = undefined;
      this.lblUTDate3 = undefined;
      this.lblUTPlayerCount3 = undefined;
      this.lblUTPlayercountbracket1 = undefined;
      this.lblUTPlayercountbracket2 = undefined;
      this.lblUTPlayercountbracket3 = undefined;
      this.lblUTView1 = undefined;
      this.lblUTView2 = undefined;
      this.lblUTView3 = undefined;
      this.tsTournamentList = undefined;
      this.imgBG17 = undefined;
      this.btnCTTimeControl = undefined;
      this.btnVTPlayersList = undefined;
      this.imgBG19 = undefined;
      this.lblUTSort = undefined;
      this.lblWCMyProfile = undefined;
      this.ADOMain = undefined;
      this.DataSource1 = undefined;
      this.tsDatabasesPage = undefined;
      this.imgBG8 = undefined;
      this.imgDBRoleRequests = undefined;
      this.tsRoleRequests = undefined;
      this.imgBG9 = undefined;
      this.btnRPAccept = undefined;
      this.btnRPDeny = undefined;
      this.lblRPRequestedRole = undefined;
      this.lblRPUsername = undefined;
      this.lblRPNameSurname = undefined;
      this.lblRPRating = undefined;
      this.imgDBViewTournaments = undefined;
      this.imgDBViewPlayerbase = undefined;
      this.tsPlayerbase = undefined;
      this.imgBG10 = undefined;
      this.dbgrd1 = undefined;
      this.btnPBFirst = undefined;
      this.btnPBLast = undefined;
      this.btnPBPrior = undefined;
      this.btnPBNext = undefined;
      this.imgBack3 = undefined;
      this.imgBack1 = undefined;
      this.imgBack14 = undefined;
      this.imgBack12 = undefined;
      this.imgBack9 = undefined;
      this.imgBack4 = undefined;
      this.imgback2 = undefined;
      this.imgBack6 = undefined;
      this.imgBack10 = undefined;
      this.lblAlreadyHaveAccount = undefined;
      this.btnAlreadyHaveAccount = undefined;
      this.tsOrganiserOptions = undefined;
      this.imgBG11 = undefined;
      this.imgBack5 = undefined;
      this.lblCT = undefined;
      this.lblViewCT = undefined;
      this.lblViewPT = undefined;
      this.dlgOpenPic1 = undefined;
      this.imgCTBanner = undefined;
      this.lblctTourPassword = undefined;
      this.lblctinitialtime = undefined;
      this.lblctIncrement = undefined;
      this.imgUTBanner1 = undefined;
      this.imgUTBanner2 = undefined;
      this.imgUTBanner3 = undefined;
      this.imgUTNext = undefined;
      this.imgUTLast = undefined;
      this.imgUTPrior = undefined;
      this.imgUTFirst = undefined;
      this.lblUTPassword1 = undefined;
      this.lblUTPassword2 = undefined;
      this.lblUTPassword3 = undefined;
      this.btnUTSort = undefined;
      this.imgVTBG = undefined;
      this.lblVTDate = undefined;
      this.lblVTLocation = undefined;
      this.lblVTName = undefined;
      this.lblVTTimeControl = undefined;
      this.lblVTVariant = undefined;
      this.imgVTBanner = undefined;
      this.edtVTPlayer1 = undefined;
      this.edtVTPlayer2 = undefined;
      this.edtVTPlayer4 = undefined;
      this.edtVTPlayer3 = undefined;
      this.edtVTPlayer6 = undefined;
      this.edtVTPlayer5 = undefined;
      this.edtVTPlayer8 = undefined;
      this.edtVTPlayer7 = undefined;
      this.lblVTNumber1 = undefined;
      this.lblVTNumber2 = undefined;
      this.lblVTNumber4 = undefined;
      this.lblVTNumber3 = undefined;
      this.lblVTNumber6 = undefined;
      this.lblVTNumber5 = undefined;
      this.lblVTNumber8 = undefined;
      this.lblVTNumber7 = undefined;
      this.lblVTRating1 = undefined;
      this.lblVTRating2 = undefined;
      this.lblVTRating3 = undefined;
      this.lblVTRating4 = undefined;
      this.lblVTRating5 = undefined;
      this.lblVTRating6 = undefined;
      this.lblVTRating7 = undefined;
      this.lblVTRating8 = undefined;
      this.tsResults8 = undefined;
      this.imgBG13 = undefined;
      this.edtTBS1P1 = undefined;
      this.edtTBS1P2 = undefined;
      this.edtTBS1P3 = undefined;
      this.edtTBS1P4 = undefined;
      this.edtTBS2P1 = undefined;
      this.edtTBS2P2 = undefined;
      this.edtTBWinner = undefined;
      this.edtTBS1P5 = undefined;
      this.edtTBS1P6 = undefined;
      this.edtTBS1P7 = undefined;
      this.edtTBS1P8 = undefined;
      this.edtTBS2P3 = undefined;
      this.edtTBS2P4 = undefined;
      this.edtTBS3P1 = undefined;
      this.edtTBS3P2 = undefined;
      this.btnTBWinS1P1 = undefined;
      this.btnTBWinS1P2 = undefined;
      this.btnTBWinS1P3 = undefined;
      this.btnTBWinS1P4 = undefined;
      this.btnTBWinS1P5 = undefined;
      this.btnTBWinS1P6 = undefined;
      this.btnTBWinS1P7 = undefined;
      this.btnTBWinS1P8 = undefined;
      this.btnTBWinS2P1 = undefined;
      this.btnTBWinS2P2 = undefined;
      this.btnTBWinS2P3 = undefined;
      this.btnTBWinS2P4 = undefined;
      this.btnTBWinS3P1 = undefined;
      this.btnTBWinS3P2 = undefined;
      this.btnTBResults = undefined;
      this.tsResults4 = undefined;
      this.imgBG12 = undefined;
      this.btnTB4WinS1P1 = undefined;
      this.btnTB4WinS1P2 = undefined;
      this.btnTB4WinS1P3 = undefined;
      this.btnTB4WinS1P4 = undefined;
      this.btnTB4WinS2P1 = undefined;
      this.btnTB4WinS2P2 = undefined;
      this.edtTB4WinS1P1 = undefined;
      this.edtTB4WinS1P2 = undefined;
      this.edtTB4WinS1P4 = undefined;
      this.edtTB4WinS1P3 = undefined;
      this.edtTB4WinS2P1 = undefined;
      this.edtTB4WinS2P2 = undefined;
      this.edtTB4Winner = undefined;
      this.btnTB4Results = undefined;
      this.imgBack7 = undefined;
      this.imgBack8 = undefined;
      this.lblVTPlayers = undefined;
      this.tsViewPastTournaments = undefined;
      this.imgBG14 = undefined;
      this.imgBack15 = undefined;
      this.scrlbxPastTournament = undefined;
      this.lblPTView = undefined;
      this.imgPTBG = undefined;
      this.tsUserProfile = undefined;
      this.imgBG15 = undefined;
      this.edtMPUsername = undefined;
      this.edtMPFirstName = undefined;
      this.edtMPLastName = undefined;
      this.edtMPRating = undefined;
      this.btnMP = undefined;
      this.imgBack13 = undefined;
      this.btn7 = undefined;
      this.tsTournamentsDB = undefined;
      this.dbgrdTDB = undefined;
      this.imgBG16 = undefined;
      this.pnlPnlTDSearch = undefined;
      this.btnTDSearch = undefined;
      this.edtTDBSearch = undefined;
      this.btnTDFilter = undefined;
      this.btnTDFirst = undefined;
      this.btnTDPrior = undefined;
      this.btnTDNext = undefined;
      this.btnTDLast = undefined;
      this.btnTDBSort = undefined;
      this.pnlTDFilter = undefined;
      this.rgpFilterTDB = undefined;
      this.pnlTDSort = undefined;
      this.rgpSortTDB = undefined;
      this.imgBack11 = undefined;
      this.btnSUShow1 = undefined;
      this.btnSUShow2 = undefined;
      this.btnLIShow = undefined;
      this.dtpCTTournamentDate = undefined;
      this.BtnCancelRequest = undefined;
      pas["Vcl.Forms"].TForm.$final.call(this);
    };
    this.lblHelloLIClick = function (Sender) {
      this.CleanUpLIPage();
      this.pcmain.SetActivePage(this.tsLogin);
    };
    this.lblHelloSUClick = function (Sender) {
      this.pcmain.SetActivePage(this.tsSignUp);
    };
    this.btnLINoAccountClick = function (Sender) {
      this.pcmain.SetActivePage(this.tsSignUp);
      this.CleanSignUpPage();
    };
    this.lblSUContinueClick = async function (Sender) {
      var sUsername = "";
      var sPassword = "";
      var sOTBRating = "";
      var sFirstName = "";
      var sLastName = "";
      if ((await pas["Vcl.Dialogs"].MessageDlg("Are you sure you want to create this Account?",pas["Vcl.Dialogs"].TMsgDlgType.mtConfirmation,rtl.createSet(pas["Vcl.Dialogs"].TMsgDlgBtn.mbYes,pas["Vcl.Dialogs"].TMsgDlgBtn.mbNo),0)) === 7) {
        return;
      };
      if (this.edtSUUsername.GetText() === "") {
        this.edtSUUsername.SetColor(255);
        (await pas["Vcl.Dialogs"].ShowMessage("Please enter a Username"));
        this.edtSUUsername.SetColor(0x412C1F);
        this.edtSUUsername.SetFocus();
        return;
      };
      if (this.edtSUFirstName.GetText() === "") {
        this.edtSUFirstName.SetColor(255);
        (await pas["Vcl.Dialogs"].ShowMessage("Please enter your First Name"));
        this.edtSUFirstName.SetColor(0x412C1F);
        this.edtSUFirstName.SetFocus();
        return;
      };
      if (this.edtSULastName.GetText() === "") {
        this.edtSULastName.SetColor(255);
        (await pas["Vcl.Dialogs"].ShowMessage("Please enter your Last Name"));
        this.edtSULastName.SetColor(0x412C1F);
        this.edtSULastName.SetFocus();
        return;
      };
      if (this.edtSUOtbRating.GetText().length < 3) {
        this.edtSUOtbRating.SetColor(255);
        (await pas["Vcl.Dialogs"].ShowMessage("Please enter a valid otb rating (Fide or Chessa)"));
        this.edtSUOtbRating.SetColor(0x412C1F);
        this.edtSUOtbRating.SetFocus();
        return;
      };
      if ((this.edtSUOtbRating.GetText().length === 4) && !(this.edtSUOtbRating.GetText().charCodeAt(0) in rtl.createSet(49,50))) {
        this.edtSUOtbRating.SetColor(255);
        (await pas["Vcl.Dialogs"].ShowMessage("Please enter a valid otb rating (Rating must be less than 3000)"));
        this.edtSUOtbRating.SetColor(0x412C1F);
        this.edtSUOtbRating.SetFocus();
        return;
      };
      if (this.edtSUPassword.GetText() === "") {
        this.edtSUPassword.SetColor(255);
        (await pas["Vcl.Dialogs"].ShowMessage("Please enter a Password"));
        this.edtSUPassword.SetColor(0x412C1F);
        this.edtSUPassword.SetFocus();
        return;
      };
      if (this.edtSUConfPassword.GetText() === "") {
        this.edtSUConfPassword.SetColor(255);
        (await pas["Vcl.Dialogs"].ShowMessage("Please confirm your Password"));
        this.edtSUConfPassword.SetColor(0x412C1F);
        this.edtSUConfPassword.SetFocus();
        return;
      };
      if (this.edtSUConfPassword.GetText() !== this.edtSUPassword.GetText()) {
        this.edtSUConfPassword.SetColor(255);
        this.edtSUPassword.SetColor(255);
        (await pas["Vcl.Dialogs"].ShowMessage("Your Passwords do not match"));
        this.edtSUConfPassword.SetColor(0x412C1F);
        this.edtSUPassword.SetColor(0x412C1F);
        this.edtSUPassword.SetFocus();
        return;
      };
      sUsername = this.edtSUUsername.GetText();
      sFirstName = this.edtSUFirstName.GetText();
      sLastName = this.edtSULastName.GetText();
      sOTBRating = this.edtSUOtbRating.GetText();
      sPassword = this.edtSUConfPassword.GetText();
      this.SwitchDBToUsers();
      this.ADOMain.First();
      while (!this.ADOMain.GetEof()) {
        if (pas["System.SysUtils"].UpperCase(this.ADOMain.GetStr("Username")) === pas["System.SysUtils"].UpperCase(sUsername)) {
          this.edtSUUsername.SetColor(255);
          (await pas["Vcl.Dialogs"].ShowMessage("This username already exists"));
          this.edtSUUsername.SetColor(0x412C1F);
          this.ADOMain.First();
          return;
        };
        this.ADOMain.Next();
      };
      this.ADOMain.Append();
      this.ADOMain.SetValue("Username",sUsername);
      this.ADOMain.SetValue("FirstName",sFirstName);
      this.ADOMain.SetValue("LastName",sLastName);
      this.ADOMain.SetValue("OTBRating",sOTBRating);
      this.ADOMain.SetValue("Encryptedpassword",this.EncryptPassword(sPassword));
      this.ADOMain.SetValue("Usertype","Undetermined");
      this.ADOMain.Post();
      $mod.sCurrentUser = sUsername;
      this.CleanSignUpPage();
      this.rgpUserType.SetEnabled(true);
      this.rgpUserType.SetIdx(-1);
      rtl.free(this,"BtnCancelRequest");
      this.pcmain.SetActivePage(this.tsUserType);
      this.lblRegister.Font.SetSize(32);
      this.lblRegister.SetCaption("Register");
    };
    this.lblLIClick = async function (Sender) {
      var sUsername = "";
      var sUserType = "";
      var sPassword = "";
      if (this.edtLIUsername.GetText() === "") {
        this.edtLIUsername.SetColor(255);
        (await pas["Vcl.Dialogs"].ShowMessage("Please enter a Username"));
        this.edtLIUsername.SetColor(0x412C1F);
        return;
      };
      if (this.edtLIPassword.GetText() === "") {
        this.edtLIPassword.SetColor(255);
        (await pas["Vcl.Dialogs"].ShowMessage("Please enter a Password"));
        this.edtLIPassword.SetColor(0x412C1F);
        return;
      };
      sUsername = this.edtLIUsername.GetText();
      sPassword = this.edtLIPassword.GetText();
      this.SwitchDBToUsers();
      this.ADOMain.First();
      while (!this.ADOMain.GetEof()) {
        if (pas["System.SysUtils"].UpperCase(this.ADOMain.GetStr("Username")) === pas["System.SysUtils"].UpperCase(sUsername)) {
          if (sPassword !== this.DecryptPassword(this.ADOMain.GetStr("EncryptedPassword"))) {
            this.edtLIPassword.SetColor(255);
            (await pas["Vcl.Dialogs"].ShowMessage("Password is Incorrect"));
            this.edtLIPassword.SetColor(0x412C1F);
            return;
          };
          this.CleanUpLIPage();
          sUserType = this.ADOMain.GetStr("Usertype");
          $mod.sCurrentUser = this.ADOMain.GetStr("Username");
          if (sUserType === "Undetermined") {
            this.pcmain.SetActivePage(this.tsUserType);
            this.lblRegister.Font.SetSize(32);
            this.lblRegister.SetCaption("Register");
            return;
          };
          if (sUserType === "Requested") {
            this.pcmain.SetActivePage(this.tsUserType);
            this.lblRegister.Font.SetSize(20);
            this.lblRegister.SetCaption("Pending Request");
            this.rgpUserType.SetEnabled(false);
            (await pas["Vcl.Dialogs"].ShowMessage("A request has been made! Accepting may take some time"));
            this.rgpUserType.SetIdx(-1);
            rtl.free(this,"BtnCancelRequest");
            this.rgpUserType.SetEnabled(true);
            this.BtnCancelRequest = pas["Vcl.StdCtrls"].TButton.$create("Create$1",[$mod.frmmain]);
            var $with = this.BtnCancelRequest;
            $with.SetParent(this.tsUserType);
            $with.SetLeft(207);
            $with.SetTop(320);
            $with.SetWidth(297);
            $with.SetHeight(40);
            $with.Font.SetSize(18);
            $with.Font.SetName("Arial");
            $with.Font.SetStyle(rtl.createSet(pas["Vcl.Graphics"].TFontStyle.fsBold));
            $with.SetCaption("Cancel Request");
            $with.OnClick = rtl.createCallback(this,"CancelRequest");
            return;
          };
          this.GoToWelcomePage(sUserType);
        };
        this.ADOMain.Next();
      };
    };
    this.lblWCViewTournamentsMouseEnter = function (Sender) {
      rtl.as(Sender,pas["Vcl.StdCtrls"].TLabel).Font.SetStyle(rtl.createSet(pas["Vcl.Graphics"].TFontStyle.fsBold,pas["Vcl.Graphics"].TFontStyle.fsUnderline));
    };
    this.lblWCViewTournamentsMouseLeave = function (Sender) {
      rtl.as(Sender,pas["Vcl.StdCtrls"].TLabel).Font.SetStyle(rtl.createSet(pas["Vcl.Graphics"].TFontStyle.fsBold));
    };
    this.lblWCViewTournamentsClick = function (Sender) {
      if (($mod.sCurrentUsersType === "A") || ($mod.sCurrentUsersType === "Owner")) {
        this.pcmain.SetActivePage(this.tsDatabasesPage);
      };
      if ($mod.sCurrentUsersType === "O") {
        this.pcmain.SetActivePage(this.tsOrganiserOptions);
        this.StoreAllTournaments();
      };
      if ($mod.sCurrentUsersType === "P") {
        this.pcmain.SetActivePage(this.tsUpcomingTournaments);
        this.StoreAllTournaments();
        this.btnUTSortClick(this.btnUTSort);
        this.DisplayUpcomingTournaments(1);
      };
    };
    this.FormActivate = function (Sender) {
      this.pcmain.SetActivePage(this.tsHello);
      $mod.iUpcomingTournamentsPosition = 1;
      $mod.iUTSortBy = 0;
      $mod.iUTPrivate = 0;
      $mod.iUTAscDesc = 0;
    };
    this.imgDBRoleRequestsClick = async function (Sender) {
      var sSavedUsername = "";
      var sSavedRole = "";
      var sSavedStatus = "";
      var bflag = false;
      this.lblRPRating.SetLeft(250);
      this.lblRPUsername.SetLeft(211);
      this.lblRPNameSurname.SetLeft(102);
      this.lblRPRequestedRole.SetLeft(146);
      this.SwitchDBToRoleRequests();
      this.pcmain.SetActivePage(this.tsRoleRequests);
      this.ADOMain.First();
      bflag = false;
      while (!this.ADOMain.GetEof() && (bflag === false)) {
        if (this.ADOMain.GetStr("RequestStatus") === "Pending") {
          if ((($mod.sCurrentUsersType === "A") && (this.ADOMain.GetStr("RequestedRole") === "Organiser")) || ($mod.sCurrentUsersType === "Owner")) {
            sSavedUsername = this.ADOMain.GetStr("Username");
            sSavedRole = this.ADOMain.GetStr("RequestedRole");
            sSavedStatus = this.ADOMain.GetStr("RequestStatus");
            bflag = true;
          };
        };
        this.ADOMain.Next();
      };
      if (bflag === false) {
        (await pas["Vcl.Dialogs"].ShowMessage("No more requests"));
        return;
      };
      this.SwitchDBToUsers();
      this.ADOMain.First();
      while (!this.ADOMain.GetEof()) {
        if (this.ADOMain.GetStr("Username") === sSavedUsername) {
          this.lblRPUsername.SetCaption("Username: " + sSavedUsername);
          this.lblRPNameSurname.SetCaption("Name and Surname: " + this.ADOMain.GetStr("FirstName") + " " + this.ADOMain.GetStr("LastName"));
          this.lblRPRating.SetCaption("Rating: " + pas["System.SysUtils"].IntToStr(this.ADOMain.GetInt("otbRating")));
          this.lblRPRequestedRole.SetCaption("Requested Role: " + sSavedRole);
        };
        this.ADOMain.Next();
      };
    };
    this.btnRPAcceptClick = async function (Sender) {
      var sSavedUsername = "";
      var sSavedRole = "";
      var sSavedStatus = "";
      var bflag = false;
      var sUsername = "";
      var sRequestedRole = "";
      if ((await pas["Vcl.Dialogs"].MessageDlg("Are you sure you want to accept this request?",pas["Vcl.Dialogs"].TMsgDlgType.mtConfirmation,rtl.createSet(pas["Vcl.Dialogs"].TMsgDlgBtn.mbYes,pas["Vcl.Dialogs"].TMsgDlgBtn.mbNo),0)) === 6) {
        this.ADOMain.First();
        sUsername = this.lblRPUsername.GetCaption();
        pas.System.Delete({get: function () {
            return sUsername;
          }, set: function (v) {
            sUsername = v;
          }},1,10);
        this.SwitchDBToRoleRequests();
        this.ADOMain.First();
        bflag = false;
        while (!this.ADOMain.GetEof() && (bflag === false)) {
          if ((this.ADOMain.GetStr("Username") === sUsername) && (this.ADOMain.GetStr("RequestStatus") === "Pending")) {
            sRequestedRole = this.ADOMain.GetStr("RequestedRole");
            this.ADOMain.Edit();
            this.ADOMain.SetValue("RequestStatus","Accepted");
            this.ADOMain.Post();
            this.SwitchDBToUsers();
            while (!this.ADOMain.GetEof() && (bflag === false)) {
              if (this.ADOMain.GetStr("Username") === sUsername) {
                this.ADOMain.Edit();
                this.ADOMain.SetValue("Usertype",sRequestedRole);
                this.ADOMain.Post();
                bflag = true;
              };
              this.ADOMain.Next();
            };
          };
          this.ADOMain.Next();
        };
        this.SwitchDBToRoleRequests();
        bflag = false;
        while (!this.ADOMain.GetEof() && (bflag === false)) {
          if (this.ADOMain.GetStr("RequestStatus") === "Pending") {
            if ((($mod.sCurrentUsersType === "A") && (this.ADOMain.GetStr("RequestedRole") === "Organiser")) || ($mod.sCurrentUsersType === "Owner")) {
              sSavedUsername = this.ADOMain.GetStr("Username");
              sSavedRole = this.ADOMain.GetStr("RequestedRole");
              sSavedStatus = this.ADOMain.GetStr("RequestStatus");
              bflag = true;
            };
          };
          this.ADOMain.Next();
        };
        if (bflag === false) {
          (await pas["Vcl.Dialogs"].ShowMessage("No more requests"));
          return;
        };
        this.SwitchDBToUsers();
        this.ADOMain.First();
        while (!this.ADOMain.GetEof()) {
          if (this.ADOMain.GetStr("Username") === sSavedUsername) {
            this.lblRPUsername.SetCaption("Username: " + sSavedUsername);
            this.lblRPNameSurname.SetCaption("Name and Surname: " + this.ADOMain.GetStr("FirstName") + " " + this.ADOMain.GetStr("LastName"));
            this.lblRPRating.SetCaption("Rating: " + pas["System.SysUtils"].IntToStr(this.ADOMain.GetInt("otbRating")));
            this.lblRPRequestedRole.SetCaption("Requested Role: " + sSavedRole);
          };
          this.ADOMain.Next();
        };
      };
    };
    this.btnRPDenyClick = async function (Sender) {
      var sSavedUsername = "";
      var sSavedRole = "";
      var sSavedStatus = "";
      var bflag = false;
      var sUsername = "";
      var sRequestedRole = "";
      if ((await pas["Vcl.Dialogs"].MessageDlg("Are you sure you want to deny this request?",pas["Vcl.Dialogs"].TMsgDlgType.mtConfirmation,rtl.createSet(pas["Vcl.Dialogs"].TMsgDlgBtn.mbYes,pas["Vcl.Dialogs"].TMsgDlgBtn.mbNo),0)) === 6) {
        this.ADOMain.First();
        sUsername = this.lblRPUsername.GetCaption();
        pas.System.Delete({get: function () {
            return sUsername;
          }, set: function (v) {
            sUsername = v;
          }},1,10);
        this.SwitchDBToRoleRequests();
        this.ADOMain.First();
        bflag = false;
        while (!this.ADOMain.GetEof() && (bflag === false)) {
          if ((this.ADOMain.GetStr("Username") === sUsername) && (this.ADOMain.GetStr("RequestStatus") === "Pending")) {
            sRequestedRole = this.ADOMain.GetStr("RequestedRole");
            this.ADOMain.Edit();
            this.ADOMain.SetValue("RequestStatus","Denied");
            this.ADOMain.Post();
            this.SwitchDBToUsers();
            while (!this.ADOMain.GetEof() && (bflag === false)) {
              if (this.ADOMain.GetStr("Username") === sUsername) {
                this.ADOMain.Edit();
                this.ADOMain.SetValue("Usertype","Undetermined");
                this.ADOMain.Post();
                bflag = true;
              };
              this.ADOMain.Next();
            };
          };
          this.ADOMain.Next();
        };
        this.SwitchDBToRoleRequests();
        bflag = false;
        while (!this.ADOMain.GetEof() && (bflag === false)) {
          if (this.ADOMain.GetStr("RequestStatus") === "Pending") {
            if ((($mod.sCurrentUsersType === "A") && (this.ADOMain.GetStr("RequestedRole") === "Organiser")) || ($mod.sCurrentUsersType === "Owner")) {
              sSavedUsername = this.ADOMain.GetStr("Username");
              sSavedRole = this.ADOMain.GetStr("RequestedRole");
              sSavedStatus = this.ADOMain.GetStr("RequestStatus");
              bflag = true;
            };
          };
          this.ADOMain.Next();
        };
        if (bflag === false) {
          (await pas["Vcl.Dialogs"].ShowMessage("No more requests"));
          return;
        };
        this.SwitchDBToUsers();
        this.ADOMain.First();
        while (!this.ADOMain.GetEof()) {
          if (this.ADOMain.GetStr("Username") === sSavedUsername) {
            this.lblRPUsername.SetCaption("Username: " + sSavedUsername);
            this.lblRPNameSurname.SetCaption("Name and Surname: " + this.ADOMain.GetStr("FirstName") + " " + this.ADOMain.GetStr("LastName"));
            this.lblRPRating.SetCaption("Rating: " + pas["System.SysUtils"].IntToStr(this.ADOMain.GetInt("otbRating")));
            this.lblRPRequestedRole.SetCaption("Requested Role: " + sSavedRole);
          };
          this.ADOMain.Next();
        };
      };
    };
    this.lblRegisterClick = async function (Sender) {
      if (this.rgpUserType.GetEnabled() === true) {
        if (this.rgpUserType.GetIdx() === -1) {
          (await pas["Vcl.Dialogs"].ShowMessage("Please choose an option"));
          return;
        };
        this.rgpUserType.SetEnabled(false);
        this.SwitchDBToUsers();
        this.ADOMain.First();
        while (!this.ADOMain.GetEof()) {
          if (this.ADOMain.GetStr("Username") === $mod.sCurrentUser) {
            if (this.rgpUserType.GetIdx() === 0) {
              this.ADOMain.Edit();
              this.ADOMain.SetValue("UserType","Participant");
              this.ADOMain.Post();
              this.GoToWelcomePage("Participant");
              return;
            };
            this.ADOMain.Edit();
            this.ADOMain.SetValue("Usertype","Requested");
            this.ADOMain.Post();
            this.SwitchDBToRoleRequests();
            this.ADOMain.Append();
            this.ADOMain.SetValue("Username",$mod.sCurrentUser);
            this.ADOMain.SetValue("RequestStatus","Pending");
            var $tmp = this.rgpUserType.GetIdx();
            if ($tmp === 1) {
              this.ADOMain.SetValue("Requestedrole","Organiser")}
             else if ($tmp === 2) this.ADOMain.SetValue("Requestedrole","Admin");
            (await pas["Vcl.Dialogs"].ShowMessage("A request has been made, accepting may take some time"));
            this.BtnCancelRequest = pas["Vcl.StdCtrls"].TButton.$create("Create$1",[$mod.frmmain]);
            var $with = this.BtnCancelRequest;
            $with.SetParent(this.tsUserType);
            $with.SetLeft(207);
            $with.SetTop(320);
            $with.SetWidth(297);
            $with.SetHeight(40);
            $with.Font.SetSize(18);
            $with.Font.SetName("Arial");
            $with.Font.SetStyle(rtl.createSet(pas["Vcl.Graphics"].TFontStyle.fsBold));
            $with.SetCaption("Cancel Request");
            $with.OnClick = rtl.createCallback(this,"CancelRequest");
          };
          this.ADOMain.Next();
        };
      };
    };
    this.imgDBViewPlayerbaseClick = function (Sender) {
      this.SwitchDBToUsers();
      this.pcmain.SetActivePage(this.tsPlayerbase);
    };
    this.btnPBFirstClick = function (Sender) {
      this.ADOMain.First();
    };
    this.btnPBPriorClick = function (Sender) {
      this.ADOMain.Prior();
    };
    this.btnPBLastClick = function (Sender) {
      this.ADOMain.Last();
    };
    this.imgBack1Click = function (Sender) {
      this.pcmain.SetActivePage(this.tsHello);
    };
    this.imgBack14Click = function (Sender) {
      this.pcmain.SetActivePage(this.tsHello);
    };
    this.imgback2Click = function (Sender) {
      this.pcmain.SetActivePage(this.tsHello);
    };
    this.btnAlreadyHaveAccountClick = function (Sender) {
      this.pcmain.SetActivePage(this.tsLogin);
      this.CleanSignUpPage();
      this.CleanUpLIPage();
    };
    this.edtSUUsernameKeyDown = async function (Sender, Key, Shift) {
      if (Key.get() === 13) (await this.lblSUContinue.OnClick(this.lblSUContinue));
    };
    this.edtLIUsernameKeyDown = async function (Sender, Key, Shift) {
      if (Key.get() === 13) (await this.lblLI.OnClick(this.lblLI));
    };
    this.lblCTClick = async function (Sender) {
      this.SwitchDBToTournaments();
      this.ADOMain.First();
      while (!this.ADOMain.GetEof()) {
        if ((pas["System.SysUtils"].UpperCase(this.ADOMain.GetStr("Organiser")) === pas["System.SysUtils"].UpperCase($mod.sCurrentUser)) && (this.ADOMain.GetStr("Status") !== "Finished")) {
          (await pas["Vcl.Dialogs"].ShowMessage("You can only have 1 ongoing tournament at a time"));
          return;
        };
        this.ADOMain.Next();
      };
      this.pcmain.SetActivePage(this.tsCreateTournament);
      this.CleanUpCTPage();
    };
    this.imgBack5Click = function (Sender) {
      this.pcmain.SetActivePage(this.tsWelcome);
    };
    this.btnCTChooseTemplateClick = async function (Sender) {
      (await pas.Templates_u.frmtemplates.ShowModal());
    };
    this.btnCTTimeControlClick = async function (Sender) {
      (await pas.choosetimecontrol_u.frmChooseTimeControl.ShowModal());
      pas.choosetimecontrol_u.frmChooseTimeControl.sedInitialTime.SetV(1);
      pas.choosetimecontrol_u.frmChooseTimeControl.sedIncrement.SetV(0);
    };
    this.edtCTTournamentNameChange = function (Sender) {
      var iPosition = 0;
      var sword = "";
      sword = pas.System.Copy(rtl.as(Sender,pas["Vcl.StdCtrls"].TEdit).GetText(),1,20);
      iPosition = rtl.as(Sender,pas["Vcl.StdCtrls"].TEdit).GetSelStart();
      if (!(sword.charCodeAt(iPosition - 1) in rtl.createSet(null,97,122,null,65,90,null,48,57))) {
        pas.System.Delete({get: function () {
            return sword;
          }, set: function (v) {
            sword = v;
          }},iPosition,1);
        rtl.as(Sender,pas["Vcl.StdCtrls"].TEdit).SetText(sword);
        rtl.as(Sender,pas["Vcl.StdCtrls"].TEdit).SetSelStart(iPosition - 1);
      };
      this.lblCTpreviewName.SetCaption(rtl.as(Sender,pas["Vcl.StdCtrls"].TEdit).GetText());
      if (this.lblCTpreviewName.GetCaption() === "") this.lblCTpreviewName.SetCaption("<TourName>");
    };
    this.edtCTTournamentVariantChange = function (Sender) {
      var iPosition = 0;
      var sword = "";
      sword = pas.System.Copy(rtl.as(Sender,pas["Vcl.StdCtrls"].TEdit).GetText(),1,20);
      iPosition = rtl.as(Sender,pas["Vcl.StdCtrls"].TEdit).GetSelStart();
      if (!(sword.charCodeAt(iPosition - 1) in rtl.createSet(null,97,122,null,65,90,null,48,57))) {
        pas.System.Delete({get: function () {
            return sword;
          }, set: function (v) {
            sword = v;
          }},iPosition,1);
        rtl.as(Sender,pas["Vcl.StdCtrls"].TEdit).SetText(sword);
        rtl.as(Sender,pas["Vcl.StdCtrls"].TEdit).SetSelStart(iPosition - 1);
      };
      this.lblCTpreviewVariant.SetCaption(rtl.as(Sender,pas["Vcl.StdCtrls"].TEdit).GetText());
      if (this.lblCTpreviewVariant.GetCaption() === "") this.lblCTpreviewVariant.SetCaption("<Variant>");
    };
    this.edtCTtournamentLocationChange = function (Sender) {
      var iPosition = 0;
      var sword = "";
      sword = pas.System.Copy(rtl.as(Sender,pas["Vcl.StdCtrls"].TEdit).GetText(),1,20);
      iPosition = rtl.as(Sender,pas["Vcl.StdCtrls"].TEdit).GetSelStart();
      if (!(sword.charCodeAt(iPosition - 1) in rtl.createSet(null,97,122,null,65,90,null,48,57))) {
        pas.System.Delete({get: function () {
            return sword;
          }, set: function (v) {
            sword = v;
          }},iPosition,1);
        rtl.as(Sender,pas["Vcl.StdCtrls"].TEdit).SetText(sword);
        rtl.as(Sender,pas["Vcl.StdCtrls"].TEdit).SetSelStart(iPosition - 1);
      };
      this.lblCTpreviewlocation.SetCaption(rtl.as(Sender,pas["Vcl.StdCtrls"].TEdit).GetText());
      if (this.lblCTpreviewlocation.GetCaption() === "") this.lblCTpreviewlocation.SetCaption("<Location>");
    };
    this.lblCTCreateTournamentClick = async function (Sender) {
      var sTourName = "";
      var sLocation = "";
      var sVariant = "";
      var sTimeControltime = "";
      var slogofile = "";
      var stimecontrolincrement = "";
      var sDate = "";
      var sTourPassword = "";
      var sLogoExtension = "";
      var imaxplayercount = 0;
      if ((await pas["Vcl.Dialogs"].MessageDlg("Are you sure you want to create this tournament?",pas["Vcl.Dialogs"].TMsgDlgType.mtConfirmation,rtl.createSet(pas["Vcl.Dialogs"].TMsgDlgBtn.mbYes,pas["Vcl.Dialogs"].TMsgDlgBtn.mbNo),0)) === 7) {
        return;
      };
      if (this.edtCTTournamentName.GetText() === "") {
        this.edtCTTournamentName.SetColor(255);
        this.scrlbxCT.VertScrollBar.SetP(0);
        (await pas["Vcl.Dialogs"].ShowMessage("Please enter the Tournament name"));
        this.edtCTTournamentName.SetColor(0x412C1F);
        this.edtCTTournamentName.SetFocus();
        return;
      };
      if (this.lblCTpreviewTime.GetCaption() === "<Time Control>") {
        this.scrlbxCT.VertScrollBar.SetP(25);
        (await pas["Vcl.Dialogs"].ShowMessage("Please choose a Time control"));
        this.btnCTTimeControl.SetFocus();
        return;
      };
      if (this.edtCTTournamentVariant.GetText() === "") {
        this.edtCTTournamentVariant.SetColor(255);
        this.scrlbxCT.VertScrollBar.SetP(50);
        (await pas["Vcl.Dialogs"].ShowMessage("Please enter the Tournament Variant"));
        this.edtCTTournamentVariant.SetColor(0x412C1F);
        this.edtCTTournamentVariant.SetFocus();
        return;
      };
      if (this.edtCTtournamentLocation.GetText() === "") {
        this.edtCTtournamentLocation.SetColor(255);
        this.scrlbxCT.VertScrollBar.SetP(75);
        (await pas["Vcl.Dialogs"].ShowMessage("Please enter the Tournament Location"));
        this.edtCTtournamentLocation.SetColor(0x412C1F);
        this.edtCTtournamentLocation.SetFocus();
        return;
      };
      if (this.cbxCTMaxPlayers.GetIdx() === -1) {
        this.scrlbxCT.VertScrollBar.SetP(100);
        (await pas["Vcl.Dialogs"].ShowMessage("Please choose a playercount"));
        this.cbxCTMaxPlayers.SetFocus();
        return;
      };
      if (this.lblCTpreviewdate.GetCaption() === "<Date>") {
        this.scrlbxCT.VertScrollBar.SetP(300);
        this.dtpCTTournamentDate.SetColor(255);
        (await pas["Vcl.Dialogs"].ShowMessage("Please choose a date"));
        this.dtpCTTournamentDate.SetFocus();
        this.dtpCTTournamentDate.SetColor(0x412C1F);
        return;
      };
      if (this.dlgOpenPic1.FFile === "") {
        slogofile = "DNE";
      } else slogofile = this.dlgOpenPic1.FFile;
      sTourName = this.edtCTTournamentName.GetText();
      sLocation = this.edtCTtournamentLocation.GetText();
      sVariant = this.edtCTTournamentVariant.GetText();
      sTimeControltime = this.lblctinitialtime.GetCaption();
      stimecontrolincrement = this.lblctIncrement.GetCaption();
      imaxplayercount = pas["System.SysUtils"].StrToInt(this.cbxCTMaxPlayers.GetText());
      sLogoExtension = pas.System.Copy(slogofile,slogofile.length - 2,3);
      sDate = pas["System.SysUtils"].DateToStr(this.dtpCTTournamentDate.GetDate());
      sTourPassword = this.lblctTourPassword.GetCaption();
      this.SwitchDBToTournaments();
      this.ADOMain.Append();
      this.ADOMain.SetValue("TournamentName",sTourName);
      this.ADOMain.SetValue("TimeControlTime",sTimeControltime);
      this.ADOMain.SetValue("TimecontrolIncrement",stimecontrolincrement);
      this.ADOMain.SetValue("Variant",sVariant);
      this.ADOMain.SetValue("Location",sLocation);
      this.ADOMain.SetValue("Maxplayercount",imaxplayercount);
      this.ADOMain.SetValue("Currentplayercount",0);
      this.ADOMain.SetValue("LogoExtension",sLogoExtension);
      this.ADOMain.SetValue("TournamentDate",sDate);
      this.ADOMain.SetValue("Organiser",$mod.sCurrentUser);
      this.ADOMain.SetValue("Password",this.EncryptPassword(sTourPassword));
      this.ADOMain.SetValue("Status","Not started");
      this.ADOMain.SetValue("TournamentTemplate",$mod.cChosenTemplate);
      this.ADOMain.Post();
      this.ADOMain.Last();
      this.imgCTBanner.FPicture.SaveToFile("Tournamentinfo\\" + pas["System.SysUtils"].IntToStr(this.ADOMain.GetInt("TourKey")) + "." + sLogoExtension);
      (await pas["Vcl.Dialogs"].ShowMessage("Tournament successfully created"));
      this.CleanUpCTPage();
      this.pcmain.SetActivePage(this.tsOrganiserOptions);
    };
    this.edtCTTournamentNameKeyDown = async function (Sender, Key, Shift) {
      if (Key.get() === 13) (await this.lblCTCreateTournament.OnClick(this.lblCTCreateTournament));
    };
    this.btnCTAddLogoClick = async function (Sender) {
      if ((await this.dlgOpenPic1.Execute())) {
        this.imgCTBanner.FPicture.LoadFromFile(this.dlgOpenPic1.FFile);
      };
    };
    this.btnCTAddDescriptionClick = async function (Sender) {
      (await pas.TourPassword_u.frmTourPassword.ShowModal());
    };
    this.imgBack3Click = function (Sender) {
      this.pcmain.SetActivePage(this.tsOrganiserOptions);
    };
    this.imgUTNextClick = function (Sender) {
      if ($mod.iUpcomingTournamentsPosition === ($mod.iTournamentCount - 2)) $mod.iUpcomingTournamentsPosition += 1;
      this.DisplayUpcomingTournaments($mod.iUpcomingTournamentsPosition);
    };
    this.imgUTPriorClick = function (Sender) {
      if ($mod.iUpcomingTournamentsPosition === 1) return;
      $mod.iUpcomingTournamentsPosition -= 1;
      this.DisplayUpcomingTournaments($mod.iUpcomingTournamentsPosition);
    };
    this.imgUTLastClick = function (Sender) {
      $mod.iUpcomingTournamentsPosition = $mod.iTournamentCount - 2;
      this.DisplayUpcomingTournaments($mod.iUpcomingTournamentsPosition);
    };
    this.imgUTFirstClick = function (Sender) {
      $mod.iUpcomingTournamentsPosition = 1;
      this.DisplayUpcomingTournaments($mod.iUpcomingTournamentsPosition);
    };
    this.lblUTSortClick = async function (Sender) {
      (await pas.TournamentSort_u.frmTournamentSort.ShowModal());
    };
    this.btnUTSortClick = function (Sender) {
      var i = 0;
      var k = 0;
      var iplekhouer = 0;
      var splekhouer = "";
      var datePlekhouer = 0.0;
      var rplekhouer = 0.0;
      for (var $l = 1, $end = $mod.iTournamentCount - 1; $l <= $end; $l++) {
        i = $l;
        for (var $l1 = i + 1, $end1 = $mod.iTournamentCount; $l1 <= $end1; $l1++) {
          k = $l1;
          if ($mod.iUTAscDesc === 0) {
            if ($mod.iUTSortBy === 0) {
              if ($mod.arrUTDate[i - 1] > $mod.arrUTDate[k - 1]) {
                datePlekhouer = $mod.arrUTDate[i - 1];
                $mod.arrUTDate[i - 1] = $mod.arrUTDate[k - 1];
                $mod.arrUTDate[k - 1] = datePlekhouer;
                iplekhouer = $mod.arrUTkeys[i - 1];
                $mod.arrUTkeys[i - 1] = $mod.arrUTkeys[k - 1];
                $mod.arrUTkeys[k - 1] = iplekhouer;
                splekhouer = $mod.arrUTName[i - 1];
                $mod.arrUTName[i - 1] = $mod.arrUTName[k - 1];
                $mod.arrUTName[k - 1] = splekhouer;
                rplekhouer = $mod.arrUTPlayercount[i - 1];
                $mod.arrUTPlayercount[i - 1] = $mod.arrUTPlayercount[k - 1];
                $mod.arrUTPlayercount[k - 1] = rplekhouer;
                iplekhouer = $mod.arrUTTimecontrolTime[i - 1];
                $mod.arrUTTimecontrolTime[i - 1] = $mod.arrUTTimecontrolTime[k - 1];
                $mod.arrUTTimecontrolTime[k - 1] = iplekhouer;
                iplekhouer = $mod.arrUTTimecontrolincrement[i - 1];
                $mod.arrUTTimecontrolincrement[i - 1] = $mod.arrUTTimecontrolincrement[k - 1];
                $mod.arrUTTimecontrolincrement[k - 1] = iplekhouer;
                splekhouer = $mod.arrUTVariant[i - 1];
                $mod.arrUTVariant[i - 1] = $mod.arrUTVariant[k - 1];
                $mod.arrUTVariant[k - 1] = splekhouer;
                splekhouer = $mod.arrUTLocation[i - 1];
                $mod.arrUTLocation[i - 1] = $mod.arrUTLocation[k - 1];
                $mod.arrUTLocation[k - 1] = splekhouer;
                iplekhouer = $mod.arrUTMaxplayercount[i - 1];
                $mod.arrUTMaxplayercount[i - 1] = $mod.arrUTMaxplayercount[k - 1];
                $mod.arrUTMaxplayercount[k - 1] = iplekhouer;
                iplekhouer = $mod.ArrUTCurrentPlayercount[i - 1];
                $mod.ArrUTCurrentPlayercount[i - 1] = $mod.ArrUTCurrentPlayercount[k - 1];
                $mod.ArrUTCurrentPlayercount[k - 1] = iplekhouer;
                splekhouer = $mod.arrUTLogoExtension[i - 1];
                $mod.arrUTLogoExtension[i - 1] = $mod.arrUTLogoExtension[k - 1];
                $mod.arrUTLogoExtension[k - 1] = splekhouer;
                splekhouer = $mod.arrUTPassword[i - 1];
                $mod.arrUTPassword[i - 1] = $mod.arrUTPassword[k - 1];
                $mod.arrUTPassword[k - 1] = splekhouer;
                splekhouer = $mod.arrUTOrganiser[i - 1];
                $mod.arrUTOrganiser[i - 1] = $mod.arrUTOrganiser[k - 1];
                $mod.arrUTOrganiser[k - 1] = splekhouer;
                splekhouer = $mod.ArrUTStatus[i - 1];
                $mod.ArrUTStatus[i - 1] = $mod.ArrUTStatus[k - 1];
                $mod.ArrUTStatus[k - 1] = splekhouer;
                splekhouer = $mod.arrUTTemplates[i - 1];
                $mod.arrUTTemplates[i - 1] = $mod.arrUTTemplates[k - 1];
                $mod.arrUTTemplates[k - 1] = splekhouer;
              };
            };
            if ($mod.iUTSortBy === 1) {
              if ($mod.arrUTName[i - 1] > $mod.arrUTName[k - 1]) {
                datePlekhouer = $mod.arrUTDate[k - 1];
                $mod.arrUTDate[k - 1] = $mod.arrUTDate[i - 1];
                $mod.arrUTDate[i - 1] = datePlekhouer;
                iplekhouer = $mod.arrUTkeys[k - 1];
                $mod.arrUTkeys[k - 1] = $mod.arrUTkeys[i - 1];
                $mod.arrUTkeys[i - 1] = iplekhouer;
                splekhouer = $mod.arrUTName[k - 1];
                $mod.arrUTName[k - 1] = $mod.arrUTName[i - 1];
                $mod.arrUTName[i - 1] = splekhouer;
                rplekhouer = $mod.arrUTPlayercount[k - 1];
                $mod.arrUTPlayercount[k - 1] = $mod.arrUTPlayercount[i - 1];
                $mod.arrUTPlayercount[i - 1] = rplekhouer;
                iplekhouer = $mod.arrUTTimecontrolTime[k - 1];
                $mod.arrUTTimecontrolTime[k - 1] = $mod.arrUTTimecontrolTime[i - 1];
                $mod.arrUTTimecontrolTime[i - 1] = iplekhouer;
                iplekhouer = $mod.arrUTTimecontrolincrement[k - 1];
                $mod.arrUTTimecontrolincrement[k - 1] = $mod.arrUTTimecontrolincrement[i - 1];
                $mod.arrUTTimecontrolincrement[i - 1] = iplekhouer;
                splekhouer = $mod.arrUTVariant[k - 1];
                $mod.arrUTVariant[k - 1] = $mod.arrUTVariant[i - 1];
                $mod.arrUTVariant[i - 1] = splekhouer;
                splekhouer = $mod.arrUTLocation[k - 1];
                $mod.arrUTLocation[k - 1] = $mod.arrUTLocation[i - 1];
                $mod.arrUTLocation[i - 1] = splekhouer;
                iplekhouer = $mod.arrUTMaxplayercount[k - 1];
                $mod.arrUTMaxplayercount[k - 1] = $mod.arrUTMaxplayercount[i - 1];
                $mod.arrUTMaxplayercount[i - 1] = iplekhouer;
                iplekhouer = $mod.ArrUTCurrentPlayercount[k - 1];
                $mod.ArrUTCurrentPlayercount[k - 1] = $mod.ArrUTCurrentPlayercount[i - 1];
                $mod.ArrUTCurrentPlayercount[i - 1] = iplekhouer;
                splekhouer = $mod.arrUTLogoExtension[k - 1];
                $mod.arrUTLogoExtension[k - 1] = $mod.arrUTLogoExtension[i - 1];
                $mod.arrUTLogoExtension[i - 1] = splekhouer;
                splekhouer = $mod.arrUTPassword[k - 1];
                $mod.arrUTPassword[k - 1] = $mod.arrUTPassword[i - 1];
                $mod.arrUTPassword[i - 1] = splekhouer;
                splekhouer = $mod.arrUTOrganiser[k - 1];
                $mod.arrUTOrganiser[k - 1] = $mod.arrUTOrganiser[i - 1];
                $mod.arrUTOrganiser[i - 1] = splekhouer;
                splekhouer = $mod.ArrUTStatus[k - 1];
                $mod.ArrUTStatus[k - 1] = $mod.ArrUTStatus[i - 1];
                $mod.ArrUTStatus[i - 1] = splekhouer;
                splekhouer = $mod.arrUTTemplates[i - 1];
                $mod.arrUTTemplates[i - 1] = $mod.arrUTTemplates[k - 1];
                $mod.arrUTTemplates[k - 1] = splekhouer;
              };
            };
            if ($mod.iUTSortBy === 2) {
              if ($mod.arrUTPlayercount[i - 1] > $mod.arrUTPlayercount[k - 1]) {
                datePlekhouer = $mod.arrUTDate[k - 1];
                $mod.arrUTDate[k - 1] = $mod.arrUTDate[i - 1];
                $mod.arrUTDate[i - 1] = datePlekhouer;
                iplekhouer = $mod.arrUTkeys[k - 1];
                $mod.arrUTkeys[k - 1] = $mod.arrUTkeys[i - 1];
                $mod.arrUTkeys[i - 1] = iplekhouer;
                splekhouer = $mod.arrUTName[k - 1];
                $mod.arrUTName[k - 1] = $mod.arrUTName[i - 1];
                $mod.arrUTName[i - 1] = splekhouer;
                rplekhouer = $mod.arrUTPlayercount[k - 1];
                $mod.arrUTPlayercount[k - 1] = $mod.arrUTPlayercount[i - 1];
                $mod.arrUTPlayercount[i - 1] = rplekhouer;
                iplekhouer = $mod.arrUTTimecontrolTime[k - 1];
                $mod.arrUTTimecontrolTime[k - 1] = $mod.arrUTTimecontrolTime[i - 1];
                $mod.arrUTTimecontrolTime[i - 1] = iplekhouer;
                iplekhouer = $mod.arrUTTimecontrolincrement[k - 1];
                $mod.arrUTTimecontrolincrement[k - 1] = $mod.arrUTTimecontrolincrement[i - 1];
                $mod.arrUTTimecontrolincrement[i - 1] = iplekhouer;
                splekhouer = $mod.arrUTVariant[k - 1];
                $mod.arrUTVariant[k - 1] = $mod.arrUTVariant[i - 1];
                $mod.arrUTVariant[i - 1] = splekhouer;
                splekhouer = $mod.arrUTLocation[k - 1];
                $mod.arrUTLocation[k - 1] = $mod.arrUTLocation[i - 1];
                $mod.arrUTLocation[i - 1] = splekhouer;
                iplekhouer = $mod.arrUTMaxplayercount[k - 1];
                $mod.arrUTMaxplayercount[k - 1] = $mod.arrUTMaxplayercount[i - 1];
                $mod.arrUTMaxplayercount[i - 1] = iplekhouer;
                iplekhouer = $mod.ArrUTCurrentPlayercount[k - 1];
                $mod.ArrUTCurrentPlayercount[k - 1] = $mod.ArrUTCurrentPlayercount[i - 1];
                $mod.ArrUTCurrentPlayercount[i - 1] = iplekhouer;
                splekhouer = $mod.arrUTLogoExtension[k - 1];
                $mod.arrUTLogoExtension[k - 1] = $mod.arrUTLogoExtension[i - 1];
                $mod.arrUTLogoExtension[i - 1] = splekhouer;
                splekhouer = $mod.arrUTPassword[k - 1];
                $mod.arrUTPassword[k - 1] = $mod.arrUTPassword[i - 1];
                $mod.arrUTPassword[i - 1] = splekhouer;
                splekhouer = $mod.arrUTOrganiser[k - 1];
                $mod.arrUTOrganiser[k - 1] = $mod.arrUTOrganiser[i - 1];
                $mod.arrUTOrganiser[i - 1] = splekhouer;
                splekhouer = $mod.ArrUTStatus[k - 1];
                $mod.ArrUTStatus[k - 1] = $mod.ArrUTStatus[i - 1];
                $mod.ArrUTStatus[i - 1] = splekhouer;
                splekhouer = $mod.arrUTTemplates[k - 1];
                $mod.arrUTTemplates[k - 1] = $mod.arrUTTemplates[i - 1];
                $mod.arrUTTemplates[i - 1] = splekhouer;
              };
            };
          };
          if ($mod.iUTAscDesc === 1) {
            if ($mod.iUTSortBy === 0) {
              if ($mod.arrUTDate[i - 1] < $mod.arrUTDate[k - 1]) {
                datePlekhouer = $mod.arrUTDate[i - 1];
                $mod.arrUTDate[i - 1] = $mod.arrUTDate[k - 1];
                $mod.arrUTDate[k - 1] = datePlekhouer;
                iplekhouer = $mod.arrUTkeys[i - 1];
                $mod.arrUTkeys[i - 1] = $mod.arrUTkeys[k - 1];
                $mod.arrUTkeys[k - 1] = iplekhouer;
                splekhouer = $mod.arrUTName[i - 1];
                $mod.arrUTName[i - 1] = $mod.arrUTName[k - 1];
                $mod.arrUTName[k - 1] = splekhouer;
                rplekhouer = $mod.arrUTPlayercount[i - 1];
                $mod.arrUTPlayercount[i - 1] = $mod.arrUTPlayercount[k - 1];
                $mod.arrUTPlayercount[k - 1] = rplekhouer;
                iplekhouer = $mod.arrUTTimecontrolTime[i - 1];
                $mod.arrUTTimecontrolTime[i - 1] = $mod.arrUTTimecontrolTime[k - 1];
                $mod.arrUTTimecontrolTime[k - 1] = iplekhouer;
                iplekhouer = $mod.arrUTTimecontrolincrement[i - 1];
                $mod.arrUTTimecontrolincrement[i - 1] = $mod.arrUTTimecontrolincrement[k - 1];
                $mod.arrUTTimecontrolincrement[k - 1] = iplekhouer;
                splekhouer = $mod.arrUTVariant[i - 1];
                $mod.arrUTVariant[i - 1] = $mod.arrUTVariant[k - 1];
                $mod.arrUTVariant[k - 1] = splekhouer;
                splekhouer = $mod.arrUTLocation[i - 1];
                $mod.arrUTLocation[i - 1] = $mod.arrUTLocation[k - 1];
                $mod.arrUTLocation[k - 1] = splekhouer;
                iplekhouer = $mod.arrUTMaxplayercount[i - 1];
                $mod.arrUTMaxplayercount[i - 1] = $mod.arrUTMaxplayercount[k - 1];
                $mod.arrUTMaxplayercount[k - 1] = iplekhouer;
                iplekhouer = $mod.ArrUTCurrentPlayercount[i - 1];
                $mod.ArrUTCurrentPlayercount[i - 1] = $mod.ArrUTCurrentPlayercount[k - 1];
                $mod.ArrUTCurrentPlayercount[k - 1] = iplekhouer;
                splekhouer = $mod.arrUTLogoExtension[i - 1];
                $mod.arrUTLogoExtension[i - 1] = $mod.arrUTLogoExtension[k - 1];
                $mod.arrUTLogoExtension[k - 1] = splekhouer;
                splekhouer = $mod.arrUTPassword[i - 1];
                $mod.arrUTPassword[i - 1] = $mod.arrUTPassword[k - 1];
                $mod.arrUTPassword[k - 1] = splekhouer;
                splekhouer = $mod.arrUTOrganiser[i - 1];
                $mod.arrUTOrganiser[i - 1] = $mod.arrUTOrganiser[k - 1];
                $mod.arrUTOrganiser[k - 1] = splekhouer;
                splekhouer = $mod.ArrUTStatus[i - 1];
                $mod.ArrUTStatus[i - 1] = $mod.ArrUTStatus[k - 1];
                $mod.ArrUTStatus[k - 1] = splekhouer;
                splekhouer = $mod.arrUTTemplates[i - 1];
                $mod.arrUTTemplates[i - 1] = $mod.arrUTTemplates[k - 1];
                $mod.arrUTTemplates[k - 1] = splekhouer;
              };
            };
            if ($mod.iUTSortBy === 1) {
              if ($mod.arrUTName[i - 1] < $mod.arrUTName[k - 1]) {
                datePlekhouer = $mod.arrUTDate[k - 1];
                $mod.arrUTDate[k - 1] = $mod.arrUTDate[i - 1];
                $mod.arrUTDate[i - 1] = datePlekhouer;
                iplekhouer = $mod.arrUTkeys[k - 1];
                $mod.arrUTkeys[k - 1] = $mod.arrUTkeys[i - 1];
                $mod.arrUTkeys[i - 1] = iplekhouer;
                splekhouer = $mod.arrUTName[k - 1];
                $mod.arrUTName[k - 1] = $mod.arrUTName[i - 1];
                $mod.arrUTName[i - 1] = splekhouer;
                rplekhouer = $mod.arrUTPlayercount[k - 1];
                $mod.arrUTPlayercount[k - 1] = $mod.arrUTPlayercount[i - 1];
                $mod.arrUTPlayercount[i - 1] = rplekhouer;
                iplekhouer = $mod.arrUTTimecontrolTime[k - 1];
                $mod.arrUTTimecontrolTime[k - 1] = $mod.arrUTTimecontrolTime[i - 1];
                $mod.arrUTTimecontrolTime[i - 1] = iplekhouer;
                iplekhouer = $mod.arrUTTimecontrolincrement[k - 1];
                $mod.arrUTTimecontrolincrement[k - 1] = $mod.arrUTTimecontrolincrement[i - 1];
                $mod.arrUTTimecontrolincrement[i - 1] = iplekhouer;
                splekhouer = $mod.arrUTVariant[k - 1];
                $mod.arrUTVariant[k - 1] = $mod.arrUTVariant[i - 1];
                $mod.arrUTVariant[i - 1] = splekhouer;
                splekhouer = $mod.arrUTLocation[k - 1];
                $mod.arrUTLocation[k - 1] = $mod.arrUTLocation[i - 1];
                $mod.arrUTLocation[i - 1] = splekhouer;
                iplekhouer = $mod.arrUTMaxplayercount[k - 1];
                $mod.arrUTMaxplayercount[k - 1] = $mod.arrUTMaxplayercount[i - 1];
                $mod.arrUTMaxplayercount[i - 1] = iplekhouer;
                iplekhouer = $mod.ArrUTCurrentPlayercount[k - 1];
                $mod.ArrUTCurrentPlayercount[k - 1] = $mod.ArrUTCurrentPlayercount[i - 1];
                $mod.ArrUTCurrentPlayercount[i - 1] = iplekhouer;
                splekhouer = $mod.arrUTLogoExtension[k - 1];
                $mod.arrUTLogoExtension[k - 1] = $mod.arrUTLogoExtension[i - 1];
                $mod.arrUTLogoExtension[i - 1] = splekhouer;
                splekhouer = $mod.arrUTPassword[k - 1];
                $mod.arrUTPassword[k - 1] = $mod.arrUTPassword[i - 1];
                $mod.arrUTPassword[i - 1] = splekhouer;
                splekhouer = $mod.arrUTOrganiser[k - 1];
                $mod.arrUTOrganiser[k - 1] = $mod.arrUTOrganiser[i - 1];
                $mod.arrUTOrganiser[i - 1] = splekhouer;
                splekhouer = $mod.ArrUTStatus[k - 1];
                $mod.ArrUTStatus[k - 1] = $mod.ArrUTStatus[i - 1];
                $mod.ArrUTStatus[i - 1] = splekhouer;
                splekhouer = $mod.arrUTTemplates[i - 1];
                $mod.arrUTTemplates[i - 1] = $mod.arrUTTemplates[k - 1];
                $mod.arrUTTemplates[k - 1] = splekhouer;
              };
            };
            if ($mod.iUTSortBy === 2) {
              if ($mod.arrUTPlayercount[i - 1] < $mod.arrUTPlayercount[k - 1]) {
                datePlekhouer = $mod.arrUTDate[k - 1];
                $mod.arrUTDate[k - 1] = $mod.arrUTDate[i - 1];
                $mod.arrUTDate[i - 1] = datePlekhouer;
                iplekhouer = $mod.arrUTkeys[k - 1];
                $mod.arrUTkeys[k - 1] = $mod.arrUTkeys[i - 1];
                $mod.arrUTkeys[i - 1] = iplekhouer;
                splekhouer = $mod.arrUTName[k - 1];
                $mod.arrUTName[k - 1] = $mod.arrUTName[i - 1];
                $mod.arrUTName[i - 1] = splekhouer;
                rplekhouer = $mod.arrUTPlayercount[k - 1];
                $mod.arrUTPlayercount[k - 1] = $mod.arrUTPlayercount[i - 1];
                $mod.arrUTPlayercount[i - 1] = rplekhouer;
                iplekhouer = $mod.arrUTTimecontrolTime[k - 1];
                $mod.arrUTTimecontrolTime[k - 1] = $mod.arrUTTimecontrolTime[i - 1];
                $mod.arrUTTimecontrolTime[i - 1] = iplekhouer;
                iplekhouer = $mod.arrUTTimecontrolincrement[k - 1];
                $mod.arrUTTimecontrolincrement[k - 1] = $mod.arrUTTimecontrolincrement[i - 1];
                $mod.arrUTTimecontrolincrement[i - 1] = iplekhouer;
                splekhouer = $mod.arrUTVariant[k - 1];
                $mod.arrUTVariant[k - 1] = $mod.arrUTVariant[i - 1];
                $mod.arrUTVariant[i - 1] = splekhouer;
                splekhouer = $mod.arrUTLocation[k - 1];
                $mod.arrUTLocation[k - 1] = $mod.arrUTLocation[i - 1];
                $mod.arrUTLocation[i - 1] = splekhouer;
                iplekhouer = $mod.arrUTMaxplayercount[k - 1];
                $mod.arrUTMaxplayercount[k - 1] = $mod.arrUTMaxplayercount[i - 1];
                $mod.arrUTMaxplayercount[i - 1] = iplekhouer;
                iplekhouer = $mod.ArrUTCurrentPlayercount[k - 1];
                $mod.ArrUTCurrentPlayercount[k - 1] = $mod.ArrUTCurrentPlayercount[i - 1];
                $mod.ArrUTCurrentPlayercount[i - 1] = iplekhouer;
                splekhouer = $mod.arrUTLogoExtension[k - 1];
                $mod.arrUTLogoExtension[k - 1] = $mod.arrUTLogoExtension[i - 1];
                $mod.arrUTLogoExtension[i - 1] = splekhouer;
                splekhouer = $mod.arrUTPassword[k - 1];
                $mod.arrUTPassword[k - 1] = $mod.arrUTPassword[i - 1];
                $mod.arrUTPassword[i - 1] = splekhouer;
                splekhouer = $mod.arrUTOrganiser[k - 1];
                $mod.arrUTOrganiser[k - 1] = $mod.arrUTOrganiser[i - 1];
                $mod.arrUTOrganiser[i - 1] = splekhouer;
                splekhouer = $mod.ArrUTStatus[k - 1];
                $mod.ArrUTStatus[k - 1] = $mod.ArrUTStatus[i - 1];
                $mod.ArrUTStatus[i - 1] = splekhouer;
                splekhouer = $mod.arrUTTemplates[i - 1];
                $mod.arrUTTemplates[i - 1] = $mod.arrUTTemplates[k - 1];
                $mod.arrUTTemplates[k - 1] = splekhouer;
              };
            };
          };
        };
      };
      if ($mod.iUTPrivate === 1) {
        for (var $l2 = 1, $end2 = $mod.iTournamentCount - 1; $l2 <= $end2; $l2++) {
          i = $l2;
          for (var $l3 = i + 1, $end3 = $mod.iTournamentCount; $l3 <= $end3; $l3++) {
            k = $l3;
            if ($mod.arrUTPassword[i - 1] !== "") {
              datePlekhouer = $mod.arrUTDate[k - 1];
              $mod.arrUTDate[k - 1] = $mod.arrUTDate[i - 1];
              $mod.arrUTDate[i - 1] = datePlekhouer;
              iplekhouer = $mod.arrUTkeys[k - 1];
              $mod.arrUTkeys[k - 1] = $mod.arrUTkeys[i - 1];
              $mod.arrUTkeys[i - 1] = iplekhouer;
              splekhouer = $mod.arrUTName[k - 1];
              $mod.arrUTName[k - 1] = $mod.arrUTName[i - 1];
              $mod.arrUTName[i - 1] = splekhouer;
              rplekhouer = $mod.arrUTPlayercount[k - 1];
              $mod.arrUTPlayercount[k - 1] = $mod.arrUTPlayercount[i - 1];
              $mod.arrUTPlayercount[i - 1] = rplekhouer;
              iplekhouer = $mod.arrUTTimecontrolTime[k - 1];
              $mod.arrUTTimecontrolTime[k - 1] = $mod.arrUTTimecontrolTime[i - 1];
              $mod.arrUTTimecontrolTime[i - 1] = iplekhouer;
              iplekhouer = $mod.arrUTTimecontrolincrement[k - 1];
              $mod.arrUTTimecontrolincrement[k - 1] = $mod.arrUTTimecontrolincrement[i - 1];
              $mod.arrUTTimecontrolincrement[i - 1] = iplekhouer;
              splekhouer = $mod.arrUTVariant[k - 1];
              $mod.arrUTVariant[k - 1] = $mod.arrUTVariant[i - 1];
              $mod.arrUTVariant[i - 1] = splekhouer;
              splekhouer = $mod.arrUTLocation[k - 1];
              $mod.arrUTLocation[k - 1] = $mod.arrUTLocation[i - 1];
              $mod.arrUTLocation[i - 1] = splekhouer;
              iplekhouer = $mod.arrUTMaxplayercount[k - 1];
              $mod.arrUTMaxplayercount[k - 1] = $mod.arrUTMaxplayercount[i - 1];
              $mod.arrUTMaxplayercount[i - 1] = iplekhouer;
              iplekhouer = $mod.ArrUTCurrentPlayercount[k - 1];
              $mod.ArrUTCurrentPlayercount[k - 1] = $mod.ArrUTCurrentPlayercount[i - 1];
              $mod.ArrUTCurrentPlayercount[i - 1] = iplekhouer;
              splekhouer = $mod.arrUTLogoExtension[k - 1];
              $mod.arrUTLogoExtension[k - 1] = $mod.arrUTLogoExtension[i - 1];
              $mod.arrUTLogoExtension[i - 1] = splekhouer;
              splekhouer = $mod.arrUTPassword[k - 1];
              $mod.arrUTPassword[k - 1] = $mod.arrUTPassword[i - 1];
              $mod.arrUTPassword[i - 1] = splekhouer;
              splekhouer = $mod.arrUTOrganiser[k - 1];
              $mod.arrUTOrganiser[k - 1] = $mod.arrUTOrganiser[i - 1];
              $mod.arrUTOrganiser[i - 1] = splekhouer;
              splekhouer = $mod.ArrUTStatus[k - 1];
              $mod.ArrUTStatus[k - 1] = $mod.ArrUTStatus[i - 1];
              $mod.ArrUTStatus[i - 1] = splekhouer;
              splekhouer = $mod.arrUTTemplates[i - 1];
              $mod.arrUTTemplates[i - 1] = $mod.arrUTTemplates[k - 1];
              $mod.arrUTTemplates[k - 1] = splekhouer;
            };
          };
        };
      };
      if ($mod.iUTPrivate === 2) {
        for (var $l4 = 1, $end4 = $mod.iTournamentCount - 1; $l4 <= $end4; $l4++) {
          i = $l4;
          for (var $l5 = i + 1, $end5 = $mod.iTournamentCount; $l5 <= $end5; $l5++) {
            k = $l5;
            if ($mod.arrUTPassword[i - 1] === "") {
              datePlekhouer = $mod.arrUTDate[k - 1];
              $mod.arrUTDate[k - 1] = $mod.arrUTDate[i - 1];
              $mod.arrUTDate[i - 1] = datePlekhouer;
              iplekhouer = $mod.arrUTkeys[k - 1];
              $mod.arrUTkeys[k - 1] = $mod.arrUTkeys[i - 1];
              $mod.arrUTkeys[i - 1] = iplekhouer;
              splekhouer = $mod.arrUTName[k - 1];
              $mod.arrUTName[k - 1] = $mod.arrUTName[i - 1];
              $mod.arrUTName[i - 1] = splekhouer;
              rplekhouer = $mod.arrUTPlayercount[k - 1];
              $mod.arrUTPlayercount[k - 1] = $mod.arrUTPlayercount[i - 1];
              $mod.arrUTPlayercount[i - 1] = rplekhouer;
              iplekhouer = $mod.arrUTTimecontrolTime[k - 1];
              $mod.arrUTTimecontrolTime[k - 1] = $mod.arrUTTimecontrolTime[i - 1];
              $mod.arrUTTimecontrolTime[i - 1] = iplekhouer;
              iplekhouer = $mod.arrUTTimecontrolincrement[k - 1];
              $mod.arrUTTimecontrolincrement[k - 1] = $mod.arrUTTimecontrolincrement[i - 1];
              $mod.arrUTTimecontrolincrement[i - 1] = iplekhouer;
              splekhouer = $mod.arrUTVariant[k - 1];
              $mod.arrUTVariant[k - 1] = $mod.arrUTVariant[i - 1];
              $mod.arrUTVariant[i - 1] = splekhouer;
              splekhouer = $mod.arrUTLocation[k - 1];
              $mod.arrUTLocation[k - 1] = $mod.arrUTLocation[i - 1];
              $mod.arrUTLocation[i - 1] = splekhouer;
              iplekhouer = $mod.arrUTMaxplayercount[k - 1];
              $mod.arrUTMaxplayercount[k - 1] = $mod.arrUTMaxplayercount[i - 1];
              $mod.arrUTMaxplayercount[i - 1] = iplekhouer;
              iplekhouer = $mod.ArrUTCurrentPlayercount[k - 1];
              $mod.ArrUTCurrentPlayercount[k - 1] = $mod.ArrUTCurrentPlayercount[i - 1];
              $mod.ArrUTCurrentPlayercount[i - 1] = iplekhouer;
              splekhouer = $mod.arrUTLogoExtension[k - 1];
              $mod.arrUTLogoExtension[k - 1] = $mod.arrUTLogoExtension[i - 1];
              $mod.arrUTLogoExtension[i - 1] = splekhouer;
              splekhouer = $mod.arrUTPassword[k - 1];
              $mod.arrUTPassword[k - 1] = $mod.arrUTPassword[i - 1];
              $mod.arrUTPassword[i - 1] = splekhouer;
              splekhouer = $mod.arrUTOrganiser[k - 1];
              $mod.arrUTOrganiser[k - 1] = $mod.arrUTOrganiser[i - 1];
              $mod.arrUTOrganiser[i - 1] = splekhouer;
              splekhouer = $mod.ArrUTStatus[k - 1];
              $mod.ArrUTStatus[k - 1] = $mod.ArrUTStatus[i - 1];
              $mod.ArrUTStatus[i - 1] = splekhouer;
              splekhouer = $mod.arrUTTemplates[i - 1];
              $mod.arrUTTemplates[i - 1] = $mod.arrUTTemplates[k - 1];
              $mod.arrUTTemplates[k - 1] = splekhouer;
            };
          };
        };
      };
      for (var $l6 = 1, $end6 = $mod.iTournamentCount - 1; $l6 <= $end6; $l6++) {
        i = $l6;
        for (var $l7 = i + 1, $end7 = $mod.iTournamentCount; $l7 <= $end7; $l7++) {
          k = $l7;
          if ($mod.ArrUTStatus[i - 1] !== "Not started") {
            datePlekhouer = $mod.arrUTDate[k - 1];
            $mod.arrUTDate[k - 1] = $mod.arrUTDate[i - 1];
            $mod.arrUTDate[i - 1] = datePlekhouer;
            iplekhouer = $mod.arrUTkeys[k - 1];
            $mod.arrUTkeys[k - 1] = $mod.arrUTkeys[i - 1];
            $mod.arrUTkeys[i - 1] = iplekhouer;
            splekhouer = $mod.arrUTName[k - 1];
            $mod.arrUTName[k - 1] = $mod.arrUTName[i - 1];
            $mod.arrUTName[i - 1] = splekhouer;
            rplekhouer = $mod.arrUTPlayercount[k - 1];
            $mod.arrUTPlayercount[k - 1] = $mod.arrUTPlayercount[i - 1];
            $mod.arrUTPlayercount[i - 1] = rplekhouer;
            iplekhouer = $mod.arrUTTimecontrolTime[k - 1];
            $mod.arrUTTimecontrolTime[k - 1] = $mod.arrUTTimecontrolTime[i - 1];
            $mod.arrUTTimecontrolTime[i - 1] = iplekhouer;
            iplekhouer = $mod.arrUTTimecontrolincrement[k - 1];
            $mod.arrUTTimecontrolincrement[k - 1] = $mod.arrUTTimecontrolincrement[i - 1];
            $mod.arrUTTimecontrolincrement[i - 1] = iplekhouer;
            splekhouer = $mod.arrUTVariant[k - 1];
            $mod.arrUTVariant[k - 1] = $mod.arrUTVariant[i - 1];
            $mod.arrUTVariant[i - 1] = splekhouer;
            splekhouer = $mod.arrUTLocation[k - 1];
            $mod.arrUTLocation[k - 1] = $mod.arrUTLocation[i - 1];
            $mod.arrUTLocation[i - 1] = splekhouer;
            iplekhouer = $mod.arrUTMaxplayercount[k - 1];
            $mod.arrUTMaxplayercount[k - 1] = $mod.arrUTMaxplayercount[i - 1];
            $mod.arrUTMaxplayercount[i - 1] = iplekhouer;
            iplekhouer = $mod.ArrUTCurrentPlayercount[k - 1];
            $mod.ArrUTCurrentPlayercount[k - 1] = $mod.ArrUTCurrentPlayercount[i - 1];
            $mod.ArrUTCurrentPlayercount[i - 1] = iplekhouer;
            splekhouer = $mod.arrUTLogoExtension[k - 1];
            $mod.arrUTLogoExtension[k - 1] = $mod.arrUTLogoExtension[i - 1];
            $mod.arrUTLogoExtension[i - 1] = splekhouer;
            splekhouer = $mod.arrUTPassword[k - 1];
            $mod.arrUTPassword[k - 1] = $mod.arrUTPassword[i - 1];
            $mod.arrUTPassword[i - 1] = splekhouer;
            splekhouer = $mod.arrUTOrganiser[k - 1];
            $mod.arrUTOrganiser[k - 1] = $mod.arrUTOrganiser[i - 1];
            $mod.arrUTOrganiser[i - 1] = splekhouer;
            splekhouer = $mod.ArrUTStatus[k - 1];
            $mod.ArrUTStatus[k - 1] = $mod.ArrUTStatus[i - 1];
            $mod.ArrUTStatus[i - 1] = splekhouer;
            splekhouer = $mod.arrUTTemplates[i - 1];
            $mod.arrUTTemplates[i - 1] = $mod.arrUTTemplates[k - 1];
            $mod.arrUTTemplates[k - 1] = splekhouer;
          };
        };
      };
      $mod.iUpcomingTournamentsPosition = 1;
      this.DisplayUpcomingTournaments($mod.iUpcomingTournamentsPosition);
    };
    this.lblUTView1Click = async function (Sender) {
      var tf = null;
      var sName = "";
      if (this.lblUTView1.GetCaption() === "Full") {
        if (pas["System.SysUtils"].FileExists("Tournamentinfo\\" + pas["System.SysUtils"].IntToStr($mod.arrUTkeys[$mod.iUpcomingTournamentsPosition - 1]) + ".txt")) {
          pas["System.SysUtils"].AssignFile({get: function () {
              return tf;
            }, set: function (v) {
              tf = v;
            }},"Tournamentinfo\\" + pas["System.SysUtils"].IntToStr($mod.arrUTkeys[$mod.iUpcomingTournamentsPosition - 1]) + ".txt");
          pas["System.SysUtils"].Reset(tf);
          while (!pas["System.SysUtils"].Eof(tf)) {
            pas["System.SysUtils"].Readln(tf,{get: function () {
                return sName;
              }, set: function (v) {
                sName = v;
              }});
            if (sName === $mod.sCurrentUser) {
              (await pas["Vcl.Dialogs"].ShowMessage(sName));
              if ($mod.arrUTPassword[$mod.iUpcomingTournamentsPosition - 1] === "") {
                $mod.iCurrentTournamentPosition = $mod.iUpcomingTournamentsPosition;
                this.ViewTournament($mod.arrUTkeys[$mod.iUpcomingTournamentsPosition - 1]);
                pas["System.SysUtils"].CloseFile(tf);
                return;
              } else {
                if ((await pas["Vcl.Dialogs"].InputBox("Enter the Password","Password","")) === this.DecryptPassword($mod.arrUTPassword[$mod.iUpcomingTournamentsPosition - 1])) {
                  $mod.iCurrentTournamentPosition = $mod.iUpcomingTournamentsPosition;
                  this.ViewTournament($mod.arrUTkeys[$mod.iUpcomingTournamentsPosition - 1]);
                  pas["System.SysUtils"].CloseFile(tf);
                  return;
                } else {
                  (await pas["Vcl.Dialogs"].ShowMessage("Incorrect Password"));
                  pas["System.SysUtils"].CloseFile(tf);
                  return;
                };
              };
            };
          };
          (await pas["Vcl.Dialogs"].ShowMessage("This tournament is already full"));
          pas["System.SysUtils"].CloseFile(tf);
          return;
        };
      };
      if ($mod.arrUTPassword[$mod.iUpcomingTournamentsPosition - 1] === "") {
        $mod.iCurrentTournamentPosition = $mod.iUpcomingTournamentsPosition;
        this.ViewTournament($mod.arrUTkeys[$mod.iUpcomingTournamentsPosition - 1]);
      } else {
        if ((await pas["Vcl.Dialogs"].InputBox("Enter the Password","Password","")) === this.DecryptPassword($mod.arrUTPassword[$mod.iUpcomingTournamentsPosition - 1])) {
          $mod.iCurrentTournamentPosition = $mod.iUpcomingTournamentsPosition;
          this.ViewTournament($mod.arrUTkeys[$mod.iUpcomingTournamentsPosition - 1]);
        } else (await pas["Vcl.Dialogs"].ShowMessage("Incorrect Password"));
      };
    };
    this.lblUTView2Click = async function (Sender) {
      var tf = null;
      var sName = "";
      if (this.lblUTView2.GetCaption() === "Full") {
        if (pas["System.SysUtils"].FileExists("Tournamentinfo\\" + pas["System.SysUtils"].IntToStr($mod.arrUTkeys[($mod.iUpcomingTournamentsPosition + 1) - 1]) + ".txt")) {
          pas["System.SysUtils"].AssignFile({get: function () {
              return tf;
            }, set: function (v) {
              tf = v;
            }},"Tournamentinfo\\" + pas["System.SysUtils"].IntToStr($mod.arrUTkeys[($mod.iUpcomingTournamentsPosition + 1) - 1]) + ".txt");
          pas["System.SysUtils"].Reset(tf);
          while (!pas["System.SysUtils"].Eof(tf)) {
            pas["System.SysUtils"].Readln(tf,{get: function () {
                return sName;
              }, set: function (v) {
                sName = v;
              }});
            if (sName === $mod.sCurrentUser) {
              (await pas["Vcl.Dialogs"].ShowMessage(sName));
              if ($mod.arrUTPassword[($mod.iUpcomingTournamentsPosition + 1) - 1] === "") {
                $mod.iCurrentTournamentPosition = $mod.iUpcomingTournamentsPosition + 1;
                this.ViewTournament($mod.arrUTkeys[($mod.iUpcomingTournamentsPosition + 1) - 1]);
                pas["System.SysUtils"].CloseFile(tf);
                return;
              } else {
                if ((await pas["Vcl.Dialogs"].InputBox("Enter the Password","Password","")) === this.DecryptPassword($mod.arrUTPassword[($mod.iUpcomingTournamentsPosition + 1) - 1])) {
                  $mod.iCurrentTournamentPosition = $mod.iUpcomingTournamentsPosition + 1;
                  this.ViewTournament($mod.arrUTkeys[($mod.iUpcomingTournamentsPosition + 1) - 1]);
                  pas["System.SysUtils"].CloseFile(tf);
                  return;
                } else {
                  (await pas["Vcl.Dialogs"].ShowMessage("Incorrect Password"));
                  pas["System.SysUtils"].CloseFile(tf);
                  return;
                };
              };
            };
          };
          (await pas["Vcl.Dialogs"].ShowMessage("This tournament is already full"));
          pas["System.SysUtils"].CloseFile(tf);
          return;
        };
      };
      if ($mod.arrUTPassword[($mod.iUpcomingTournamentsPosition + 1) - 1] === "") {
        $mod.iCurrentTournamentPosition = $mod.iUpcomingTournamentsPosition + 1;
        this.ViewTournament($mod.arrUTkeys[($mod.iUpcomingTournamentsPosition + 1) - 1]);
      } else {
        if ((await pas["Vcl.Dialogs"].InputBox("Enter the Password","Password","")) === this.DecryptPassword($mod.arrUTPassword[($mod.iUpcomingTournamentsPosition + 1) - 1])) {
          $mod.iCurrentTournamentPosition = $mod.iUpcomingTournamentsPosition + 1;
          this.ViewTournament($mod.arrUTkeys[($mod.iUpcomingTournamentsPosition + 1) - 1]);
        } else (await pas["Vcl.Dialogs"].ShowMessage("Incorrect Password"));
      };
    };
    this.lblUTView3Click = async function (Sender) {
      var tf = null;
      var sName = "";
      if (this.lblUTView3.GetCaption() === "Full") {
        if (pas["System.SysUtils"].FileExists("Tournamentinfo\\" + pas["System.SysUtils"].IntToStr($mod.arrUTkeys[($mod.iUpcomingTournamentsPosition + 2) - 1]) + ".txt")) {
          pas["System.SysUtils"].AssignFile({get: function () {
              return tf;
            }, set: function (v) {
              tf = v;
            }},"Tournamentinfo\\" + pas["System.SysUtils"].IntToStr($mod.arrUTkeys[($mod.iUpcomingTournamentsPosition + 2) - 1]) + ".txt");
          pas["System.SysUtils"].Reset(tf);
          while (!pas["System.SysUtils"].Eof(tf)) {
            pas["System.SysUtils"].Readln(tf,{get: function () {
                return sName;
              }, set: function (v) {
                sName = v;
              }});
            if (sName === $mod.sCurrentUser) {
              (await pas["Vcl.Dialogs"].ShowMessage(sName));
              if ($mod.arrUTPassword[($mod.iUpcomingTournamentsPosition + 2) - 1] === "") {
                $mod.iCurrentTournamentPosition = $mod.iUpcomingTournamentsPosition + 2;
                this.ViewTournament($mod.arrUTkeys[($mod.iUpcomingTournamentsPosition + 2) - 1]);
                pas["System.SysUtils"].CloseFile(tf);
                return;
              } else {
                if ((await pas["Vcl.Dialogs"].InputBox("Enter the Password","Password","")) === this.DecryptPassword($mod.arrUTPassword[($mod.iUpcomingTournamentsPosition + 2) - 1])) {
                  $mod.iCurrentTournamentPosition = $mod.iUpcomingTournamentsPosition + 2;
                  this.ViewTournament($mod.arrUTkeys[($mod.iUpcomingTournamentsPosition + 2) - 1]);
                  pas["System.SysUtils"].CloseFile(tf);
                  return;
                } else {
                  (await pas["Vcl.Dialogs"].ShowMessage("Incorrect Password"));
                  pas["System.SysUtils"].CloseFile(tf);
                  return;
                };
              };
            };
          };
          (await pas["Vcl.Dialogs"].ShowMessage("This tournament is already full"));
          pas["System.SysUtils"].CloseFile(tf);
          return;
        };
      };
      if ($mod.arrUTPassword[($mod.iUpcomingTournamentsPosition + 2) - 1] === "") {
        $mod.iCurrentTournamentPosition = $mod.iUpcomingTournamentsPosition + 2;
        this.ViewTournament($mod.arrUTkeys[($mod.iUpcomingTournamentsPosition + 2) - 1]);
      } else {
        if ((await pas["Vcl.Dialogs"].InputBox("Enter the Password","Password","")) === this.DecryptPassword($mod.arrUTPassword[($mod.iUpcomingTournamentsPosition + 2) - 1])) {
          $mod.iCurrentTournamentPosition = $mod.iUpcomingTournamentsPosition + 2;
          this.ViewTournament($mod.arrUTkeys[($mod.iUpcomingTournamentsPosition + 2) - 1]);
        } else (await pas["Vcl.Dialogs"].ShowMessage("Incorrect Password"));
      };
    };
    this.btnVTPlayersListClick = async function (Sender) {
      var iCount = 0;
      var i = 0;
      var tf = null;
      var arrTf1 = rtl.arraySetLength(null,"",16);
      if (rtl.as(Sender,pas["Vcl.StdCtrls"].TButton).GetCaption() === "Results") {
        this.LoadBrackets($mod.arrUTMaxplayercount[$mod.iCurrentTournamentPosition - 1]);
      };
      if (rtl.as(Sender,pas["Vcl.StdCtrls"].TButton).GetCaption() === "Join") {
        if ((await pas["Vcl.Dialogs"].MessageDlg("Are you sure?",pas["Vcl.Dialogs"].TMsgDlgType.mtConfirmation,rtl.createSet(pas["Vcl.Dialogs"].TMsgDlgBtn.mbYes,pas["Vcl.Dialogs"].TMsgDlgBtn.mbNo),0)) === 6) {
          pas["System.SysUtils"].AssignFile({get: function () {
              return tf;
            }, set: function (v) {
              tf = v;
            }},"TournamentInfo\\" + pas["System.SysUtils"].IntToStr($mod.iCurrentTournamentKey) + ".txt");
          if (!pas["System.SysUtils"].FileExists("TournamentInfo\\" + pas["System.SysUtils"].IntToStr($mod.iCurrentTournamentKey) + ".txt")) {
            pas["System.SysUtils"].Rewrite(tf);
          };
          pas["System.SysUtils"].Append(tf);
          pas["System.SysUtils"].Writeln(tf,$mod.sCurrentUser);
          pas["System.SysUtils"].CloseFile(tf);
          $mod.ArrUTCurrentPlayercount[$mod.iCurrentTournamentPosition - 1] += 1;
          $mod.arrUTPlayercount[$mod.iCurrentTournamentPosition - 1] = $mod.ArrUTCurrentPlayercount[$mod.iCurrentTournamentPosition - 1] / $mod.arrUTMaxplayercount[$mod.iCurrentTournamentPosition - 1];
          this.SwitchDBToTournaments();
          this.ADOMain.First();
          while (!this.ADOMain.GetEof()) {
            if (this.ADOMain.GetInt("TourKey") === $mod.iCurrentTournamentKey) {
              this.ADOMain.Edit();
              this.ADOMain.SetValue("CurrentPlayercount",this.ADOMain.GetInt("CurrentPlayercount") + 1);
              this.ADOMain.Post();
            };
            this.ADOMain.Next();
          };
          rtl.as(Sender,pas["Vcl.StdCtrls"].TButton).SetCaption("Leave");
          this.ViewTournament($mod.iCurrentTournamentKey);
          return;
        };
      };
      if (rtl.as(Sender,pas["Vcl.StdCtrls"].TButton).GetCaption() === "Leave") {
        if ((await pas["Vcl.Dialogs"].MessageDlg("Are you sure?",pas["Vcl.Dialogs"].TMsgDlgType.mtConfirmation,rtl.createSet(pas["Vcl.Dialogs"].TMsgDlgBtn.mbYes,pas["Vcl.Dialogs"].TMsgDlgBtn.mbNo),0)) === 6) {
          pas["System.SysUtils"].AssignFile({get: function () {
              return tf;
            }, set: function (v) {
              tf = v;
            }},"TournamentInfo\\" + pas["System.SysUtils"].IntToStr($mod.iCurrentTournamentKey) + ".txt");
          pas["System.SysUtils"].Reset(tf);
          iCount = 0;
          while (!pas["System.SysUtils"].Eof(tf)) {
            iCount += 1;
            pas["System.SysUtils"].Readln(tf,{a: iCount - 1, p: arrTf1, get: function () {
                return this.p[this.a];
              }, set: function (v) {
                this.p[this.a] = v;
              }});
          };
          pas["System.SysUtils"].Rewrite(tf);
          pas["System.SysUtils"].Append(tf);
          for (var $l = 1, $end = iCount - 1; $l <= $end; $l++) {
            i = $l;
            if (arrTf1[i - 1] !== $mod.sCurrentUser) pas["System.SysUtils"].Writeln(tf,arrTf1[i - 1]);
          };
          pas["System.SysUtils"].CloseFile(tf);
          this.SwitchDBToTournaments();
          this.ADOMain.First();
          while (!this.ADOMain.GetEof()) {
            if (this.ADOMain.GetInt("TourKey") === $mod.iCurrentTournamentKey) {
              this.ADOMain.Edit();
              this.ADOMain.SetValue("CurrentPlayercount",this.ADOMain.GetInt("CurrentPlayercount") - 1);
              this.ADOMain.Post();
            };
            this.ADOMain.Next();
          };
          $mod.ArrUTCurrentPlayercount[$mod.iCurrentTournamentPosition - 1] -= 1;
          $mod.arrUTPlayercount[$mod.iCurrentTournamentPosition - 1] = $mod.ArrUTCurrentPlayercount[$mod.iCurrentTournamentPosition - 1] / $mod.arrUTMaxplayercount[$mod.iCurrentTournamentPosition - 1];
          this.ViewTournament($mod.iCurrentTournamentKey);
        };
      };
    };
    this.imgBack10Click = function (Sender) {
      if ($mod.sCurrentUsersType === "P") {
        this.pcmain.SetActivePage(this.tsUpcomingTournaments);
        this.DisplayUpcomingTournaments($mod.iUpcomingTournamentsPosition);
      } else this.pcmain.SetActivePage(this.tsOrganiserOptions);
    };
    this.lblViewCTClick = async function (Sender) {
      var bflag = false;
      var i = 0;
      bflag = false;
      this.StoreAllTournaments();
      for (var $l = 1, $end = $mod.iTournamentCount; $l <= $end; $l++) {
        i = $l;
        if (($mod.arrUTOrganiser[i - 1] === $mod.sCurrentUser) && ($mod.ArrUTStatus[i - 1] !== "Finished")) {
          bflag = true;
          $mod.iCurrentTournamentPosition = i;
        };
      };
      if (bflag === false) {
        (await pas["Vcl.Dialogs"].ShowMessage("You do not have any ongoing Tournaments"));
        return;
      };
      this.ViewTournament($mod.arrUTkeys[$mod.iCurrentTournamentPosition - 1]);
    };
    this.imgBack7Click = function (Sender) {
      this.pcmain.SetActivePage(this.tsTournamentList);
    };
    this.btnTBWinS1P1Click = function (Sender) {
      if ($mod.ArrUTStatus[$mod.iCurrentTournamentPosition - 1] === "Stage 1") {
        this.edtTBS1P1.SetColor(65280);
        this.edtTBS1P2.SetColor(255);
        this.edtTBS2P1.SetText(this.edtTBS1P1.GetText());
      };
    };
    this.btnTBResultsClick = async function (Sender) {
      var tf = null;
      if ($mod.ArrUTStatus[$mod.iCurrentTournamentPosition - 1] === "Not started") {
        if ($mod.arrUTMaxplayercount[$mod.iCurrentTournamentPosition - 1] !== $mod.ArrUTCurrentPlayercount[$mod.iCurrentTournamentPosition - 1]) {
          (await pas["Vcl.Dialogs"].ShowMessage("Wait for the tournament to full up"));
          return;
        };
        this.SwitchDBToTournaments();
        pas["System.SysUtils"].AssignFile({get: function () {
            return tf;
          }, set: function (v) {
            tf = v;
          }},"TournamentInfo\\" + pas["System.SysUtils"].IntToStr($mod.iCurrentTournamentKey) + "Results.txt");
        pas["System.SysUtils"].Rewrite(tf);
        pas["System.SysUtils"].CloseFile(tf);
        this.ADOMain.First();
        while (!this.ADOMain.GetEof()) {
          if (this.ADOMain.GetInt("Tourkey") === $mod.arrUTkeys[$mod.iCurrentTournamentPosition - 1]) {
            this.ADOMain.Edit();
            this.ADOMain.SetValue("Status","Stage 1");
            this.ADOMain.Post();
            $mod.ArrUTStatus[$mod.iCurrentTournamentPosition - 1] = "Stage 1";
          };
          this.ADOMain.Next();
        };
        rtl.as(Sender,pas["Vcl.StdCtrls"].TButton).SetCaption("Enter Results");
        return;
      };
      if ($mod.ArrUTStatus[$mod.iCurrentTournamentPosition - 1] === "Stage 1") {
        if (this.edtTBS2P1.GetText() === "") {
          this.edtTBS1P1.SetColor(255);
          this.edtTBS1P2.SetColor(255);
          (await pas["Vcl.Dialogs"].ShowMessage("Please enter all the results"));
          this.edtTBS1P1.SetColor(16777215);
          this.edtTBS1P2.SetColor(16777215);
          return;
        };
        if (this.edtTBS2P2.GetText() === "") {
          this.edtTBS1P3.SetColor(255);
          this.edtTBS1P4.SetColor(255);
          (await pas["Vcl.Dialogs"].ShowMessage("Please enter all the results"));
          this.edtTBS1P3.SetColor(16777215);
          this.edtTBS1P4.SetColor(16777215);
          return;
        };
        if (this.edtTBS2P3.GetText() === "") {
          this.edtTBS1P5.SetColor(255);
          this.edtTBS1P6.SetColor(255);
          (await pas["Vcl.Dialogs"].ShowMessage("Please enter all the results"));
          this.edtTBS1P5.SetColor(16777215);
          this.edtTBS1P6.SetColor(16777215);
          return;
        };
        if (this.edtTBS2P4.GetText() === "") {
          this.edtTBS1P7.SetColor(255);
          this.edtTBS1P8.SetColor(255);
          (await pas["Vcl.Dialogs"].ShowMessage("Please enter all the results"));
          this.edtTBS1P7.SetColor(16777215);
          this.edtTBS1P8.SetColor(16777215);
          return;
        };
        if ((await pas["Vcl.Dialogs"].MessageDlg("Are you sure these results are correct?",pas["Vcl.Dialogs"].TMsgDlgType.mtConfirmation,rtl.createSet(pas["Vcl.Dialogs"].TMsgDlgBtn.mbYes,pas["Vcl.Dialogs"].TMsgDlgBtn.mbNo),0)) !== 6) {
          return;
        };
        pas["System.SysUtils"].AssignFile({get: function () {
            return tf;
          }, set: function (v) {
            tf = v;
          }},"TournamentInfo\\" + pas["System.SysUtils"].IntToStr($mod.iCurrentTournamentKey) + "Results.txt");
        if (!pas["System.SysUtils"].FileExists("TournamentInfo\\" + pas["System.SysUtils"].IntToStr($mod.iCurrentTournamentKey) + "Results.txt")) {
          pas["System.SysUtils"].Rewrite(tf);
        };
        pas["System.SysUtils"].Append(tf);
        pas["System.SysUtils"].Writeln(tf,"Stage 1");
        pas["System.SysUtils"].Writeln(tf,this.edtTBS2P1.GetText());
        pas["System.SysUtils"].Writeln(tf,this.edtTBS2P2.GetText());
        pas["System.SysUtils"].Writeln(tf,this.edtTBS2P3.GetText());
        pas["System.SysUtils"].Writeln(tf,this.edtTBS2P4.GetText());
        pas["System.SysUtils"].CloseFile(tf);
        this.SwitchDBToTournaments();
        this.ADOMain.First();
        while (!this.ADOMain.GetEof()) {
          if (this.ADOMain.GetInt("Tourkey") === $mod.arrUTkeys[$mod.iCurrentTournamentPosition - 1]) {
            this.ADOMain.Edit();
            this.ADOMain.SetValue("Status","Stage 2");
            this.ADOMain.Post();
            $mod.ArrUTStatus[$mod.iCurrentTournamentPosition - 1] = "Stage 2";
          };
          this.ADOMain.Next();
        };
        return;
      };
      if ($mod.ArrUTStatus[$mod.iCurrentTournamentPosition - 1] === "Stage 2") {
        if (this.edtTBS3P1.GetText() === "") {
          this.edtTBS2P1.SetColor(255);
          this.edtTBS2P3.SetColor(255);
          (await pas["Vcl.Dialogs"].ShowMessage("Please enter all the results"));
          this.edtTBS2P3.SetColor(16777215);
          this.edtTBS2P1.SetColor(16777215);
          return;
        };
        if (this.edtTBS3P2.GetText() === "") {
          this.edtTBS2P2.SetColor(255);
          this.edtTBS2P4.SetColor(255);
          (await pas["Vcl.Dialogs"].ShowMessage("Please enter all the results"));
          this.edtTBS2P2.SetColor(16777215);
          this.edtTBS2P4.SetColor(16777215);
          return;
        };
        if ((await pas["Vcl.Dialogs"].MessageDlg("Are you sure these results are correct?",pas["Vcl.Dialogs"].TMsgDlgType.mtConfirmation,rtl.createSet(pas["Vcl.Dialogs"].TMsgDlgBtn.mbYes,pas["Vcl.Dialogs"].TMsgDlgBtn.mbNo),0)) !== 6) {
          return;
        };
        pas["System.SysUtils"].AssignFile({get: function () {
            return tf;
          }, set: function (v) {
            tf = v;
          }},"TournamentInfo\\" + pas["System.SysUtils"].IntToStr($mod.iCurrentTournamentKey) + "Results.txt");
        if (!pas["System.SysUtils"].FileExists("TournamentInfo\\" + pas["System.SysUtils"].IntToStr($mod.iCurrentTournamentKey) + "Results.txt")) {
          pas["System.SysUtils"].Rewrite(tf);
        };
        pas["System.SysUtils"].Append(tf);
        pas["System.SysUtils"].Writeln(tf,"Stage 2");
        pas["System.SysUtils"].Writeln(tf,this.edtTBS3P1.GetText());
        pas["System.SysUtils"].Writeln(tf,this.edtTBS3P2.GetText());
        pas["System.SysUtils"].CloseFile(tf);
        this.SwitchDBToTournaments();
        this.ADOMain.First();
        while (!this.ADOMain.GetEof()) {
          if (this.ADOMain.GetInt("Tourkey") === $mod.arrUTkeys[$mod.iCurrentTournamentPosition - 1]) {
            this.ADOMain.Edit();
            this.ADOMain.SetValue("Status","Stage 3");
            this.ADOMain.Post();
            $mod.ArrUTStatus[$mod.iCurrentTournamentPosition - 1] = "Stage 3";
          };
          this.ADOMain.Next();
        };
        return;
      };
      if ($mod.ArrUTStatus[$mod.iCurrentTournamentPosition - 1] === "Stage 3") {
        if (this.edtTBWinner.GetText() === "") {
          this.edtTBS3P1.SetColor(255);
          this.edtTBS3P2.SetColor(255);
          (await pas["Vcl.Dialogs"].ShowMessage("Please enter all the results"));
          this.edtTBS3P1.SetColor(16777215);
          this.edtTBS3P2.SetColor(16777215);
          return;
        };
        if ((await pas["Vcl.Dialogs"].MessageDlg("Are you sure these results are correct?",pas["Vcl.Dialogs"].TMsgDlgType.mtConfirmation,rtl.createSet(pas["Vcl.Dialogs"].TMsgDlgBtn.mbYes,pas["Vcl.Dialogs"].TMsgDlgBtn.mbNo),0)) !== 6) {
          return;
        };
        pas["System.SysUtils"].AssignFile({get: function () {
            return tf;
          }, set: function (v) {
            tf = v;
          }},"TournamentInfo\\" + pas["System.SysUtils"].IntToStr($mod.iCurrentTournamentKey) + "Results.txt");
        if (!pas["System.SysUtils"].FileExists("TournamentInfo\\" + pas["System.SysUtils"].IntToStr($mod.iCurrentTournamentKey) + "Results.txt")) {
          pas["System.SysUtils"].Rewrite(tf);
        };
        pas["System.SysUtils"].Append(tf);
        pas["System.SysUtils"].Writeln(tf,"Stage 3");
        pas["System.SysUtils"].Writeln(tf,this.edtTBWinner.GetText());
        pas["System.SysUtils"].CloseFile(tf);
        this.SwitchDBToTournaments();
        this.ADOMain.First();
        while (!this.ADOMain.GetEof()) {
          if (this.ADOMain.GetInt("Tourkey") === $mod.arrUTkeys[$mod.iCurrentTournamentPosition - 1]) {
            this.ADOMain.Edit();
            this.ADOMain.SetValue("Status","Finished");
            this.ADOMain.Post();
            $mod.ArrUTStatus[$mod.iCurrentTournamentPosition - 1] = "Finished";
          };
          this.ADOMain.Next();
        };
        return;
      };
    };
    this.btnTBWinS1P2Click = function (Sender) {
      if ($mod.ArrUTStatus[$mod.iCurrentTournamentPosition - 1] === "Stage 1") {
        this.edtTBS1P2.SetColor(65280);
        this.edtTBS1P1.SetColor(255);
        this.edtTBS2P1.SetText(this.edtTBS1P2.GetText());
      };
    };
    this.btnTBWinS1P3Click = function (Sender) {
      if ($mod.ArrUTStatus[$mod.iCurrentTournamentPosition - 1] === "Stage 1") {
        this.edtTBS1P3.SetColor(65280);
        this.edtTBS1P4.SetColor(255);
        this.edtTBS2P2.SetText(this.edtTBS1P3.GetText());
      };
    };
    this.btnTBWinS1P4Click = function (Sender) {
      if ($mod.ArrUTStatus[$mod.iCurrentTournamentPosition - 1] === "Stage 1") {
        this.edtTBS1P4.SetColor(65280);
        this.edtTBS1P3.SetColor(255);
        this.edtTBS2P2.SetText(this.edtTBS1P4.GetText());
      };
    };
    this.btnTBWinS1P5Click = function (Sender) {
      if ($mod.ArrUTStatus[$mod.iCurrentTournamentPosition - 1] === "Stage 1") {
        this.edtTBS1P5.SetColor(65280);
        this.edtTBS1P6.SetColor(255);
        this.edtTBS2P3.SetText(this.edtTBS1P5.GetText());
      };
    };
    this.btnTBWinS1P6Click = function (Sender) {
      if ($mod.ArrUTStatus[$mod.iCurrentTournamentPosition - 1] === "Stage 1") {
        this.edtTBS1P6.SetColor(65280);
        this.edtTBS1P5.SetColor(255);
        this.edtTBS2P3.SetText(this.edtTBS1P6.GetText());
      };
    };
    this.btnTBWinS1P7Click = function (Sender) {
      if ($mod.ArrUTStatus[$mod.iCurrentTournamentPosition - 1] === "Stage 1") {
        this.edtTBS1P7.SetColor(65280);
        this.edtTBS1P8.SetColor(255);
        this.edtTBS2P4.SetText(this.edtTBS1P7.GetText());
      };
    };
    this.btnTBWinS1P8Click = function (Sender) {
      if ($mod.ArrUTStatus[$mod.iCurrentTournamentPosition - 1] === "Stage 1") {
        this.edtTBS1P8.SetColor(65280);
        this.edtTBS1P7.SetColor(255);
        this.edtTBS2P4.SetText(this.edtTBS1P8.GetText());
      };
    };
    this.btnTBWinS2P1Click = function (Sender) {
      if ($mod.ArrUTStatus[$mod.iCurrentTournamentPosition - 1] === "Stage 2") {
        this.edtTBS2P1.SetColor(65280);
        this.edtTBS2P3.SetColor(255);
        this.edtTBS3P1.SetText(this.edtTBS2P1.GetText());
      };
    };
    this.btnTBWinS2P2Click = function (Sender) {
      if ($mod.ArrUTStatus[$mod.iCurrentTournamentPosition - 1] === "Stage 2") {
        this.edtTBS2P3.SetColor(65280);
        this.edtTBS2P1.SetColor(255);
        this.edtTBS3P1.SetText(this.edtTBS2P3.GetText());
      };
    };
    this.btnTBWinS2P3Click = function (Sender) {
      if ($mod.ArrUTStatus[$mod.iCurrentTournamentPosition - 1] === "Stage 2") {
        this.edtTBS2P2.SetColor(65280);
        this.edtTBS2P4.SetColor(255);
        this.edtTBS3P2.SetText(this.edtTBS2P2.GetText());
      };
    };
    this.btnTBWinS2P4Click = function (Sender) {
      if ($mod.ArrUTStatus[$mod.iCurrentTournamentPosition - 1] === "Stage 2") {
        this.edtTBS2P4.SetColor(65280);
        this.edtTBS2P2.SetColor(255);
        this.edtTBS3P2.SetText(this.edtTBS2P4.GetText());
      };
    };
    this.btnTBWinS3P1Click = function (Sender) {
      if ($mod.ArrUTStatus[$mod.iCurrentTournamentPosition - 1] === "Stage 3") {
        this.edtTBS3P1.SetColor(65280);
        this.edtTBS3P2.SetColor(255);
        this.edtTBWinner.SetText(this.edtTBS3P1.GetText());
        this.edtTBWinner.SetColor(55295);
      };
    };
    this.btnTBWinS3P2Click = function (Sender) {
      if ($mod.ArrUTStatus[$mod.iCurrentTournamentPosition - 1] === "Stage 3") {
        this.edtTBS3P2.SetColor(65280);
        this.edtTBS3P1.SetColor(255);
        this.edtTBWinner.SetText(this.edtTBS3P2.GetText());
        this.edtTBWinner.SetColor(55295);
      };
    };
    this.btnTB4WinS1P1Click = function (Sender) {
      if ($mod.ArrUTStatus[$mod.iCurrentTournamentPosition - 1] === "Stage 1") {
        this.edtTB4WinS1P1.SetColor(65280);
        this.edtTB4WinS1P2.SetColor(255);
        this.edtTB4WinS2P1.SetText(this.edtTB4WinS1P1.GetText());
      };
    };
    this.btnTB4WinS1P2Click = function (Sender) {
      if ($mod.ArrUTStatus[$mod.iCurrentTournamentPosition - 1] === "Stage 1") {
        this.edtTB4WinS1P2.SetColor(65280);
        this.edtTB4WinS1P1.SetColor(255);
        this.edtTB4WinS2P1.SetText(this.edtTB4WinS1P2.GetText());
      };
    };
    this.btnTB4WinS1P3Click = function (Sender) {
      if ($mod.ArrUTStatus[$mod.iCurrentTournamentPosition - 1] === "Stage 1") {
        this.edtTB4WinS1P3.SetColor(65280);
        this.edtTB4WinS1P4.SetColor(255);
        this.edtTB4WinS2P2.SetText(this.edtTB4WinS1P3.GetText());
      };
    };
    this.btnTB4WinS1P4Click = function (Sender) {
      if ($mod.ArrUTStatus[$mod.iCurrentTournamentPosition - 1] === "Stage 1") {
        this.edtTB4WinS1P4.SetColor(65280);
        this.edtTB4WinS1P3.SetColor(255);
        this.edtTB4WinS2P2.SetText(this.edtTB4WinS1P4.GetText());
      };
    };
    this.btnTB4ResultsClick = async function (Sender) {
      var tf = null;
      if ($mod.ArrUTStatus[$mod.iCurrentTournamentPosition - 1] === "Not started") {
        if ($mod.arrUTMaxplayercount[$mod.iCurrentTournamentPosition - 1] !== $mod.ArrUTCurrentPlayercount[$mod.iCurrentTournamentPosition - 1]) {
          (await pas["Vcl.Dialogs"].ShowMessage("Wait for the tournament to full up"));
          return;
        };
        this.SwitchDBToTournaments();
        this.ADOMain.First();
        while (!this.ADOMain.GetEof()) {
          if (this.ADOMain.GetInt("Tourkey") === $mod.arrUTkeys[$mod.iCurrentTournamentPosition - 1]) {
            this.ADOMain.Edit();
            this.ADOMain.SetValue("Status","Stage 1");
            this.ADOMain.Post();
            $mod.ArrUTStatus[$mod.iCurrentTournamentPosition - 1] = "Stage 1";
          };
          this.ADOMain.Next();
        };
        rtl.as(Sender,pas["Vcl.StdCtrls"].TButton).SetCaption("Enter Results");
        return;
      };
      if ($mod.ArrUTStatus[$mod.iCurrentTournamentPosition - 1] === "Stage 1") {
        if (this.edtTB4WinS2P1.GetText() === "") {
          this.edtTB4WinS1P1.SetColor(255);
          this.edtTB4WinS1P2.SetColor(255);
          (await pas["Vcl.Dialogs"].ShowMessage("Please enter all the results"));
          this.edtTB4WinS1P1.SetColor(16777215);
          this.edtTB4WinS1P2.SetColor(16777215);
          return;
        };
        if (this.edtTB4WinS2P2.GetText() === "") {
          this.edtTB4WinS1P3.SetColor(255);
          this.edtTB4WinS1P4.SetColor(255);
          (await pas["Vcl.Dialogs"].ShowMessage("Please enter all the results"));
          this.edtTB4WinS1P3.SetColor(16777215);
          this.edtTB4WinS1P4.SetColor(16777215);
          return;
        };
        if ((await pas["Vcl.Dialogs"].MessageDlg("Are you sure these results are correct?",pas["Vcl.Dialogs"].TMsgDlgType.mtConfirmation,rtl.createSet(pas["Vcl.Dialogs"].TMsgDlgBtn.mbYes,pas["Vcl.Dialogs"].TMsgDlgBtn.mbNo),0)) !== 6) {
          return;
        };
        pas["System.SysUtils"].AssignFile({get: function () {
            return tf;
          }, set: function (v) {
            tf = v;
          }},"TournamentInfo\\" + pas["System.SysUtils"].IntToStr($mod.iCurrentTournamentKey) + "Results.txt");
        if (!pas["System.SysUtils"].FileExists("TournamentInfo\\" + pas["System.SysUtils"].IntToStr($mod.iCurrentTournamentKey) + "Results.txt")) {
          pas["System.SysUtils"].Rewrite(tf);
        };
        pas["System.SysUtils"].Append(tf);
        pas["System.SysUtils"].Writeln(tf,"Stage 1");
        pas["System.SysUtils"].Writeln(tf,this.edtTB4WinS2P1.GetText());
        pas["System.SysUtils"].Writeln(tf,this.edtTB4WinS2P2.GetText());
        pas["System.SysUtils"].CloseFile(tf);
        this.SwitchDBToTournaments();
        this.ADOMain.First();
        while (!this.ADOMain.GetEof()) {
          if (this.ADOMain.GetInt("Tourkey") === $mod.arrUTkeys[$mod.iCurrentTournamentPosition - 1]) {
            this.ADOMain.Edit();
            this.ADOMain.SetValue("Status","Stage 2");
            this.ADOMain.Post();
            $mod.ArrUTStatus[$mod.iCurrentTournamentPosition - 1] = "Stage 2";
          };
          this.ADOMain.Next();
        };
        return;
      };
      if ($mod.ArrUTStatus[$mod.iCurrentTournamentPosition - 1] === "Stage 2") {
        if (this.edtTB4Winner.GetText() === "") {
          this.edtTB4WinS2P1.SetColor(255);
          this.edtTB4WinS2P2.SetColor(255);
          (await pas["Vcl.Dialogs"].ShowMessage("Please enter all the results"));
          this.edtTB4WinS2P1.SetColor(16777215);
          this.edtTB4WinS2P2.SetColor(16777215);
          return;
        };
        if ((await pas["Vcl.Dialogs"].MessageDlg("Are you sure these results are correct?",pas["Vcl.Dialogs"].TMsgDlgType.mtConfirmation,rtl.createSet(pas["Vcl.Dialogs"].TMsgDlgBtn.mbYes,pas["Vcl.Dialogs"].TMsgDlgBtn.mbNo),0)) !== 6) {
          return;
        };
        pas["System.SysUtils"].AssignFile({get: function () {
            return tf;
          }, set: function (v) {
            tf = v;
          }},"TournamentInfo\\" + pas["System.SysUtils"].IntToStr($mod.iCurrentTournamentKey) + "Results.txt");
        if (!pas["System.SysUtils"].FileExists("TournamentInfo\\" + pas["System.SysUtils"].IntToStr($mod.iCurrentTournamentKey) + "Results.txt")) {
          pas["System.SysUtils"].Rewrite(tf);
        };
        pas["System.SysUtils"].Append(tf);
        pas["System.SysUtils"].Writeln(tf,"Stage 2");
        pas["System.SysUtils"].Writeln(tf,this.edtTB4Winner.GetText());
        pas["System.SysUtils"].CloseFile(tf);
        this.SwitchDBToTournaments();
        this.ADOMain.First();
        while (!this.ADOMain.GetEof()) {
          if (this.ADOMain.GetInt("Tourkey") === $mod.arrUTkeys[$mod.iCurrentTournamentPosition - 1]) {
            this.ADOMain.Edit();
            this.ADOMain.SetValue("Status","Finished");
            this.ADOMain.Post();
            $mod.ArrUTStatus[$mod.iCurrentTournamentPosition - 1] = "Finished";
          };
          this.ADOMain.Next();
        };
        return;
      };
    };
    this.btnTB4WinS2P1Click = function (Sender) {
      if ($mod.ArrUTStatus[$mod.iCurrentTournamentPosition - 1] === "Stage 2") {
        this.edtTB4WinS2P1.SetColor(65280);
        this.edtTB4WinS2P2.SetColor(255);
        this.edtTB4Winner.SetText(this.edtTB4WinS2P1.GetText());
        this.edtTB4Winner.SetColor(55295);
      };
    };
    this.btnTB4WinS2P2Click = function (Sender) {
      if ($mod.ArrUTStatus[$mod.iCurrentTournamentPosition - 1] === "Stage 2") {
        this.edtTB4WinS2P2.SetColor(65280);
        this.edtTB4WinS2P1.SetColor(255);
        this.edtTB4Winner.SetText(this.edtTB4WinS2P2.GetText());
        this.edtTB4Winner.SetColor(55295);
      };
    };
    this.lblViewPTClick = function (Sender) {
      this.SortTournaments();
      this.LoadPastTournaments();
      this.scrlbxPastTournament.VertScrollBar.SetP(0);
      this.pcmain.SetActivePage(this.tsViewPastTournaments);
    };
    this.imgBack15Click = function (Sender) {
      var i = 0;
      for (var $l = 1, $end = $mod.iPastTournamentCount; $l <= $end; $l++) {
        i = $l;
        rtl.free($mod.arrPTEdits,i - 1);
        rtl.free($mod.arrPTViewbtn,i - 1);
      };
      this.pcmain.SetActivePage(this.tsOrganiserOptions);
    };
    this.btn7Click = function (Sender) {
      this.pcmain.SetActivePage(this.tsHello);
    };
    this.imgBack13Click = function (Sender) {
      this.pcmain.SetActivePage(this.tsWelcome);
    };
    this.lblWCMyProfileClick = function (Sender) {
      var bflag = false;
      this.StoreAllTournaments();
      this.pcmain.SetActivePage(this.tsUserProfile);
      if (($mod.sCurrentUsersType === "A") || ($mod.sCurrentUsersType === "Owner")) {
        this.btnMP.SetCaption("View Databases");
      };
      if (($mod.sCurrentUsersType === "P") || ($mod.sCurrentUsersType === "O")) {
        this.btnMP.SetCaption("Past Tournaments");
      };
      this.SwitchDBToUsers();
      this.ADOMain.First();
      bflag = false;
      while (!this.ADOMain.GetEof() && (bflag === false)) {
        if (this.ADOMain.GetStr("Username") === $mod.sCurrentUser) {
          bflag = true;
          this.edtMPUsername.SetText($mod.sCurrentUser);
          this.edtMPRating.SetText("Rating: " + pas["System.SysUtils"].IntToStr(this.ADOMain.GetInt("OTBRating")));
          this.edtMPFirstName.SetText("Name: " + this.ADOMain.GetStr("FirstName"));
          this.edtMPLastName.SetText("Surname: " + this.ADOMain.GetStr("LastName"));
        };
        this.ADOMain.Next();
      };
    };
    this.imgBack12Click = function (Sender) {
      this.pcmain.SetActivePage(this.tsWelcome);
    };
    this.btnMPClick = function (Sender) {
      if (($mod.sCurrentUsersType === "O") || ($mod.sCurrentUsersType === "P")) {
        this.pcmain.SetActivePage(this.tsViewPastTournaments);
        this.LoadPastTournaments();
      };
    };
    this.lblWCAboutClick = async function (Sender) {
      (await pas.AboutPage_u.frmaboutpage.ShowModal());
    };
    this.lblWCContactUsClick = async function (Sender) {
      (await pas.ContactUs_u.frmContactUs.ShowModal());
    };
    this.imgBack4Click = function (Sender) {
      this.pcmain.SetActivePage(this.tsWelcome);
    };
    this.imgDBViewTournamentsClick = function (Sender) {
      this.SwitchDBToTournaments();
      this.pcmain.SetActivePage(this.tsTournamentsDB);
    };
    this.btnTDFirstClick = function (Sender) {
      this.ADOMain.First();
    };
    this.btnTDPriorClick = function (Sender) {
      this.ADOMain.Prior();
    };
    this.btnTDNextClick = function (Sender) {
      this.ADOMain.Next();
    };
    this.btnTDLastClick = function (Sender) {
      this.ADOMain.Append();
    };
    this.btnTDFilterClick = function (Sender) {
      this.ADOMain.SetFiltered(false);
      if (this.rgpFilterTDB.GetIdx() !== 0) {
        this.ADOMain.SetFilter("Status = " + pas["System.SysUtils"].QuotedStr(this.rgpFilterTDB.Items.GetLine(this.rgpFilterTDB.GetIdx())));
        this.ADOMain.SetFiltered(true);
      } else this.ADOMain.SetFilter("");
    };
    this.btnTDBSortClick = function (Sender) {
      var $tmp = this.rgpSortTDB.GetIdx();
      if ($tmp === 0) {
        this.ADOMain.SetSort("TournamentName ASC");
      } else if ($tmp === 1) {
        this.ADOMain.SetSort("Location ASC");
      } else if ($tmp === 2) {
        this.ADOMain.SetSort("Organiser ASC");
      } else if ($tmp === 3) {
        this.ADOMain.SetSort("TournamentDate ASC");
      } else if ($tmp === 4) {
        this.ADOMain.SetSort("TournamentName DESC");
      } else if ($tmp === 5) {
        this.ADOMain.SetSort("Location DESC");
      } else if ($tmp === 6) {
        this.ADOMain.SetSort("Organiser DESC");
      } else if ($tmp === 7) {
        this.ADOMain.SetSort("TournamentDate DESC");
      };
    };
    this.btnTDSearchClick = function (Sender) {
      this.ADOMain.Locate("TournamentKey",this.edtTDBSearch.GetText(),rtl.createSet(pas["Data.DB"].TLocateOption.loCaseInsensitive,pas["Data.DB"].TLocateOption.loPartialKey));
    };
    this.edtSUUsernameChange = function (Sender) {
      var iPosition = 0;
      var sword = "";
      sword = pas.System.Copy(rtl.as(Sender,pas["Vcl.StdCtrls"].TEdit).GetText(),1,20);
      iPosition = rtl.as(Sender,pas["Vcl.StdCtrls"].TEdit).GetSelStart();
      if (!(sword.charCodeAt(iPosition - 1) in rtl.createSet(null,97,122,null,65,90,95,45,null,48,57))) {
        pas.System.Delete({get: function () {
            return sword;
          }, set: function (v) {
            sword = v;
          }},iPosition,1);
        rtl.as(Sender,pas["Vcl.StdCtrls"].TEdit).SetText(sword);
        rtl.as(Sender,pas["Vcl.StdCtrls"].TEdit).SetSelStart(iPosition - 1);
      };
    };
    this.edtSUFirstNameChange = function (Sender) {
      var iPosition = 0;
      var sword = "";
      sword = pas.System.Copy(rtl.as(Sender,pas["Vcl.StdCtrls"].TEdit).GetText(),1,20);
      iPosition = rtl.as(Sender,pas["Vcl.StdCtrls"].TEdit).GetSelStart();
      if (!(sword.charCodeAt(iPosition - 1) in rtl.createSet(null,97,122,null,65,90))) {
        pas.System.Delete({get: function () {
            return sword;
          }, set: function (v) {
            sword = v;
          }},iPosition,1);
        rtl.as(Sender,pas["Vcl.StdCtrls"].TEdit).SetText(sword);
        rtl.as(Sender,pas["Vcl.StdCtrls"].TEdit).SetSelStart(iPosition - 1);
      };
    };
    this.edtSULastNameChange = function (Sender) {
      var iPosition = 0;
      var sword = "";
      sword = pas.System.Copy(rtl.as(Sender,pas["Vcl.StdCtrls"].TEdit).GetText(),1,20);
      iPosition = rtl.as(Sender,pas["Vcl.StdCtrls"].TEdit).GetSelStart();
      if (!(sword.charCodeAt(iPosition - 1) in rtl.createSet(null,97,122,null,65,90))) {
        pas.System.Delete({get: function () {
            return sword;
          }, set: function (v) {
            sword = v;
          }},iPosition,1);
        rtl.as(Sender,pas["Vcl.StdCtrls"].TEdit).SetText(sword);
        rtl.as(Sender,pas["Vcl.StdCtrls"].TEdit).SetSelStart(iPosition - 1);
      };
    };
    this.edtSUPasswordChange = function (Sender) {
      var iPosition = 0;
      var sword = "";
      sword = pas.System.Copy(rtl.as(Sender,pas["Vcl.StdCtrls"].TEdit).GetText(),1,20);
      iPosition = rtl.as(Sender,pas["Vcl.StdCtrls"].TEdit).GetSelStart();
      if (!(sword.charCodeAt(iPosition - 1) in rtl.createSet(null,97,122,null,65,90,95,45,64,42,null,48,57))) {
        pas.System.Delete({get: function () {
            return sword;
          }, set: function (v) {
            sword = v;
          }},iPosition,1);
        rtl.as(Sender,pas["Vcl.StdCtrls"].TEdit).SetText(sword);
        rtl.as(Sender,pas["Vcl.StdCtrls"].TEdit).SetSelStart(iPosition - 1);
      };
    };
    this.edtSUConfPasswordChange = function (Sender) {
      var iPosition = 0;
      var sword = "";
      sword = pas.System.Copy(rtl.as(Sender,pas["Vcl.StdCtrls"].TEdit).GetText(),1,20);
      iPosition = rtl.as(Sender,pas["Vcl.StdCtrls"].TEdit).GetSelStart();
      if (!(sword.charCodeAt(iPosition - 1) in rtl.createSet(null,97,122,null,65,90,95,45,64,42,null,48,57))) {
        pas.System.Delete({get: function () {
            return sword;
          }, set: function (v) {
            sword = v;
          }},iPosition,1);
        rtl.as(Sender,pas["Vcl.StdCtrls"].TEdit).SetText(sword);
        rtl.as(Sender,pas["Vcl.StdCtrls"].TEdit).SetSelStart(iPosition - 1);
      };
    };
    this.edtLIUsernameChange = function (Sender) {
      var iPosition = 0;
      var sword = "";
      sword = pas.System.Copy(rtl.as(Sender,pas["Vcl.StdCtrls"].TEdit).GetText(),1,20);
      iPosition = rtl.as(Sender,pas["Vcl.StdCtrls"].TEdit).GetSelStart();
      if (!(sword.charCodeAt(iPosition - 1) in rtl.createSet(null,97,122,null,65,90,45,95,null,48,57))) {
        pas.System.Delete({get: function () {
            return sword;
          }, set: function (v) {
            sword = v;
          }},iPosition,1);
        rtl.as(Sender,pas["Vcl.StdCtrls"].TEdit).SetText(sword);
        rtl.as(Sender,pas["Vcl.StdCtrls"].TEdit).SetSelStart(iPosition - 1);
      };
    };
    this.edtLIPasswordChange = function (Sender) {
      var iPosition = 0;
      var sword = "";
      sword = pas.System.Copy(rtl.as(Sender,pas["Vcl.StdCtrls"].TEdit).GetText(),1,20);
      iPosition = rtl.as(Sender,pas["Vcl.StdCtrls"].TEdit).GetSelStart();
      if (!(sword.charCodeAt(iPosition - 1) in rtl.createSet(null,97,122,null,65,90,95,45,64,42,null,48,57))) {
        pas.System.Delete({get: function () {
            return sword;
          }, set: function (v) {
            sword = v;
          }},iPosition,1);
        rtl.as(Sender,pas["Vcl.StdCtrls"].TEdit).SetText(sword);
        rtl.as(Sender,pas["Vcl.StdCtrls"].TEdit).SetSelStart(iPosition - 1);
      };
    };
    this.imgBack11Click = function (Sender) {
      this.pcmain.SetActivePage(this.tsDatabasesPage);
    };
    this.imgBack9Click = function (Sender) {
      this.pcmain.SetActivePage(this.tsDatabasesPage);
    };
    this.btnSUShow1Click = function (Sender) {
      if (this.btnSUShow1.GetCaption() === "Show") {
        this.btnSUShow1.SetCaption("Hide");
        this.edtSUPassword.SetPasswordChar("\x00");
      } else {
        this.edtSUPassword.SetPasswordChar("*");
        this.btnSUShow1.SetCaption("Show");
      };
    };
    this.btnLIShowClick = function (Sender) {
      if (this.btnLIShow.GetCaption() === "Show") {
        this.btnLIShow.SetCaption("Hide");
        this.edtLIPassword.SetPasswordChar("\x00");
      } else {
        this.btnLIShow.SetCaption("Show");
        this.edtLIPassword.SetPasswordChar("*");
      };
    };
    this.btnSUShow2Click = function (Sender) {
      if (this.btnSUShow2.GetCaption() === "Show") {
        this.btnSUShow2.SetCaption("Hide");
        this.edtSUConfPassword.SetPasswordChar("\x00");
      } else {
        this.edtSUConfPassword.SetPasswordChar("*");
        this.btnSUShow2.SetCaption("Show");
      };
    };
    this.CancelRequest = function (Sender) {
      this.SwitchDBToRoleRequests();
      this.ADOMain.First();
      while (!this.ADOMain.GetEof()) {
        if ((this.ADOMain.GetStr("Username") === $mod.sCurrentUser) && (this.ADOMain.GetStr("Requeststatus") === "Pending")) {
          this.ADOMain.Edit();
          this.ADOMain.SetValue("Requeststatus","Cancelled");
          this.ADOMain.Post();
          this.SwitchDBToUsers();
          this.ADOMain.First();
          while (!this.ADOMain.GetEof()) {
            if (this.ADOMain.GetStr("Username") === $mod.sCurrentUser) {
              this.ADOMain.Edit();
              this.ADOMain.SetValue("UserType","Undetermined");
              this.ADOMain.Post();
              rtl.free(this,"BtnCancelRequest");
              this.rgpUserType.SetEnabled(true);
              this.rgpUserType.SetIdx(-1);
              return;
            };
            this.ADOMain.Next();
          };
        };
        this.ADOMain.Next();
      };
    };
    this.GoToWelcomePage = function (sUserType) {
      this.pcmain.SetActivePage(this.tsWelcome);
      this.lblWCUser.SetCaption($mod.sCurrentUser);
      if (sUserType === "Participant") {
        this.lblWCViewTournaments.SetCaption("Upcoming Tournaments");
        this.lblWCViewTournaments.SetLeft(282);
        $mod.sCurrentUsersType = "P";
      };
      if (sUserType === "Organiser") {
        this.lblWCViewTournaments.SetCaption("View Tournaments");
        this.lblWCViewTournaments.SetLeft(334);
        $mod.sCurrentUsersType = "O";
      };
      if (sUserType === "Admin") {
        this.lblWCViewTournaments.SetCaption("View Databases");
        this.lblWCViewTournaments.SetLeft(360);
        $mod.sCurrentUsersType = "A";
      };
      if (sUserType === "Owner") {
        this.lblWCViewTournaments.SetCaption("View Databases");
        this.lblWCViewTournaments.SetLeft(360);
        $mod.sCurrentUsersType = "Owner";
      };
    };
    this.LoadBrackets = function (iPlayercount) {
      var tf = null;
      var arrBrackets = rtl.arraySetLength(null,"",25);
      var iCount = 0;
      if ($mod.arrUTMaxplayercount[$mod.iCurrentTournamentPosition - 1] === 4) {
        if ($mod.sCurrentUsersType === "O") {
          this.btnTB4WinS1P1.SetEnabled(true);
          this.btnTB4WinS1P2.SetEnabled(true);
          this.btnTB4WinS1P3.SetEnabled(true);
          this.btnTB4WinS1P4.SetEnabled(true);
          this.btnTB4WinS2P1.SetEnabled(true);
          this.btnTB4WinS2P2.SetEnabled(true);
          this.btnTB4Results.SetEnabled(true);
        } else {
          this.btnTB4WinS1P1.SetEnabled(false);
          this.btnTB4WinS1P2.SetEnabled(false);
          this.btnTB4WinS1P3.SetEnabled(false);
          this.btnTB4WinS1P4.SetEnabled(false);
          this.btnTB4WinS2P1.SetEnabled(false);
          this.btnTB4WinS2P2.SetEnabled(false);
          this.btnTB4Results.SetEnabled(false);
        };
        this.edtTB4WinS1P1.SetColor(16777215);
        this.edtTB4WinS1P2.SetColor(16777215);
        this.edtTB4WinS1P3.SetColor(16777215);
        this.edtTB4WinS1P4.SetColor(16777215);
        this.edtTB4WinS2P1.SetColor(16777215);
        this.edtTB4WinS2P2.SetColor(16777215);
        this.edtTB4Winner.SetColor(16777215);
        this.pcmain.SetActivePage(this.tsResults4);
        this.edtTB4WinS1P1.SetText($mod.arrPlayersList[0]);
        this.edtTB4WinS1P2.SetText($mod.arrPlayersList[2]);
        this.edtTB4WinS1P3.SetText($mod.arrPlayersList[1]);
        this.edtTB4WinS1P4.SetText($mod.arrPlayersList[3]);
        if (($mod.ArrUTStatus[$mod.iCurrentTournamentPosition - 1] === "Not started") || ($mod.ArrUTStatus[$mod.iCurrentTournamentPosition - 1] === "Stage 1")) {
          this.btnTB4Results.SetCaption("Start Tournament");
          return;
        } else this.btnTB4Results.SetCaption("Enter Results");
        pas["System.SysUtils"].AssignFile({get: function () {
            return tf;
          }, set: function (v) {
            tf = v;
          }},"TournamentInfo\\" + pas["System.SysUtils"].IntToStr($mod.iCurrentTournamentKey) + "Results.txt");
        pas["System.SysUtils"].Reset(tf);
        iCount = 0;
        while (!pas["System.SysUtils"].Eof(tf)) {
          iCount += 1;
          pas["System.SysUtils"].Readln(tf,{a: iCount - 1, p: arrBrackets, get: function () {
              return this.p[this.a];
            }, set: function (v) {
              this.p[this.a] = v;
            }});
        };
        pas["System.SysUtils"].CloseFile(tf);
        if ($mod.ArrUTStatus[$mod.iCurrentTournamentPosition - 1] === "Stage 2") {
          this.edtTB4WinS2P1.SetText(arrBrackets[1]);
          this.edtTB4WinS2P2.SetText(arrBrackets[2]);
          if (this.edtTB4WinS1P1.GetText() === this.edtTB4WinS2P1.GetText()) {
            this.edtTB4WinS1P1.SetColor(65280);
            this.edtTB4WinS1P2.SetColor(255);
          } else {
            this.edtTB4WinS1P2.SetColor(65280);
            this.edtTB4WinS1P1.SetColor(255);
          };
          if (this.edtTB4WinS1P3.GetText() === this.edtTB4WinS2P2.GetText()) {
            this.edtTB4WinS1P3.SetColor(65280);
            this.edtTB4WinS1P4.SetColor(255);
          } else {
            this.edtTB4WinS1P4.SetColor(65280);
            this.edtTB4WinS1P3.SetColor(255);
          };
        };
        if ($mod.ArrUTStatus[$mod.iCurrentTournamentPosition - 1] === "Finished") {
          this.edtTB4WinS2P1.SetText(arrBrackets[1]);
          this.edtTB4WinS2P2.SetText(arrBrackets[2]);
          this.edtTB4Winner.SetText(arrBrackets[4]);
          if (this.edtTB4WinS1P1.GetText() === this.edtTB4WinS2P1.GetText()) {
            this.edtTB4WinS1P1.SetColor(65280);
            this.edtTB4WinS1P2.SetColor(255);
          } else {
            this.edtTB4WinS1P2.SetColor(65280);
            this.edtTB4WinS1P1.SetColor(255);
          };
          if (this.edtTB4WinS1P3.GetText() === this.edtTB4WinS2P2.GetText()) {
            this.edtTB4WinS1P3.SetColor(65280);
            this.edtTB4WinS1P4.SetColor(255);
          } else {
            this.edtTB4WinS1P4.SetColor(65280);
            this.edtTB4WinS1P3.SetColor(255);
          };
          this.edtTB4Winner.SetColor(55295);
          if (this.edtTB4WinS2P1.GetText() === this.edtTB4Winner.GetText()) {
            this.edtTB4WinS2P1.SetColor(65280);
            this.edtTB4WinS2P2.SetColor(255);
          } else {
            this.edtTB4WinS2P2.SetColor(65280);
            this.edtTB4WinS2P1.SetColor(255);
          };
        };
      };
      if ($mod.arrUTMaxplayercount[$mod.iCurrentTournamentPosition - 1] === 8) {
        if ($mod.sCurrentUsersType === "O") {
          this.btnTBWinS1P1.SetEnabled(true);
          this.btnTBWinS1P2.SetEnabled(true);
          this.btnTBWinS1P3.SetEnabled(true);
          this.btnTBWinS1P4.SetEnabled(true);
          this.btnTBWinS1P5.SetEnabled(true);
          this.btnTBWinS1P6.SetEnabled(true);
          this.btnTBWinS1P7.SetEnabled(true);
          this.btnTBWinS1P8.SetEnabled(true);
          this.btnTBWinS2P1.SetEnabled(true);
          this.btnTBWinS2P2.SetEnabled(true);
          this.btnTBWinS2P3.SetEnabled(true);
          this.btnTBWinS2P4.SetEnabled(true);
          this.btnTBWinS3P1.SetEnabled(true);
          this.btnTBWinS3P2.SetEnabled(true);
          this.btnTBResults.SetEnabled(true);
        } else {
          this.btnTBWinS1P1.SetEnabled(false);
          this.btnTBWinS1P2.SetEnabled(false);
          this.btnTBWinS1P3.SetEnabled(false);
          this.btnTBWinS1P4.SetEnabled(false);
          this.btnTBWinS1P5.SetEnabled(false);
          this.btnTBWinS1P6.SetEnabled(false);
          this.btnTBWinS1P7.SetEnabled(false);
          this.btnTBWinS1P8.SetEnabled(false);
          this.btnTBWinS2P1.SetEnabled(false);
          this.btnTBWinS2P2.SetEnabled(false);
          this.btnTBWinS2P3.SetEnabled(false);
          this.btnTBWinS2P4.SetEnabled(false);
          this.btnTBWinS3P1.SetEnabled(false);
          this.btnTBWinS3P2.SetEnabled(false);
          this.btnTBResults.SetEnabled(false);
        };
        this.pcmain.SetActivePage(this.tsResults8);
        this.edtTBS1P1.SetText($mod.arrPlayersList[0]);
        this.edtTBS1P2.SetText($mod.arrPlayersList[4]);
        this.edtTBS1P3.SetText($mod.arrPlayersList[1]);
        this.edtTBS1P4.SetText($mod.arrPlayersList[5]);
        this.edtTBS1P5.SetText($mod.arrPlayersList[2]);
        this.edtTBS1P6.SetText($mod.arrPlayersList[6]);
        this.edtTBS1P7.SetText($mod.arrPlayersList[3]);
        this.edtTBS1P8.SetText($mod.arrPlayersList[7]);
        this.edtTBS1P1.SetColor(16777215);
        this.edtTBS1P2.SetColor(16777215);
        this.edtTBS1P3.SetColor(16777215);
        this.edtTBS1P4.SetColor(16777215);
        this.edtTBS1P5.SetColor(16777215);
        this.edtTBS1P6.SetColor(16777215);
        this.edtTBS1P7.SetColor(16777215);
        this.edtTBS1P8.SetColor(16777215);
        this.edtTBS2P1.SetColor(16777215);
        this.edtTBS2P2.SetColor(16777215);
        this.edtTBS2P3.SetColor(16777215);
        this.edtTBS2P4.SetColor(16777215);
        this.edtTBS3P1.SetColor(16777215);
        this.edtTBS3P2.SetColor(16777215);
        this.edtTBWinner.SetColor(16777215);
        if (($mod.ArrUTStatus[$mod.iCurrentTournamentPosition - 1] === "Not started") || ($mod.ArrUTStatus[$mod.iCurrentTournamentPosition - 1] === "Stage 1")) {
          this.btnTBResults.SetCaption("Start Tournament");
          return;
        } else this.btnTB4Results.SetCaption("Enter Results");
        pas["System.SysUtils"].AssignFile({get: function () {
            return tf;
          }, set: function (v) {
            tf = v;
          }},"TournamentInfo\\" + pas["System.SysUtils"].IntToStr($mod.iCurrentTournamentKey) + "Results.txt");
        pas["System.SysUtils"].Reset(tf);
        iCount = 0;
        while (!pas["System.SysUtils"].Eof(tf)) {
          iCount += 1;
          pas["System.SysUtils"].Readln(tf,{a: iCount - 1, p: arrBrackets, get: function () {
              return this.p[this.a];
            }, set: function (v) {
              this.p[this.a] = v;
            }});
        };
        pas["System.SysUtils"].CloseFile(tf);
        if ($mod.ArrUTStatus[$mod.iCurrentTournamentPosition - 1] === "Stage 2") {
          this.edtTBS2P1.SetText(arrBrackets[1]);
          this.edtTBS2P2.SetText(arrBrackets[2]);
          this.edtTBS2P3.SetText(arrBrackets[3]);
          this.edtTBS2P4.SetText(arrBrackets[4]);
          if (this.edtTBS1P1.GetText() === this.edtTBS2P1.GetText()) {
            this.edtTBS1P1.SetColor(65280);
            this.edtTBS1P2.SetColor(255);
          } else {
            this.edtTBS1P2.SetColor(65280);
            this.edtTBS1P1.SetColor(255);
          };
          if (this.edtTBS1P3.GetText() === this.edtTBS2P2.GetText()) {
            this.edtTBS1P3.SetColor(65280);
            this.edtTBS1P4.SetColor(255);
          } else {
            this.edtTBS1P4.SetColor(65280);
            this.edtTBS1P3.SetColor(255);
          };
          if (this.edtTBS1P5.GetText() === this.edtTBS2P3.GetText()) {
            this.edtTBS1P5.SetColor(65280);
            this.edtTBS1P6.SetColor(255);
          } else {
            this.edtTBS1P6.SetColor(65280);
            this.edtTBS1P5.SetColor(255);
          };
          if (this.edtTBS1P1.GetText() === this.edtTBS2P4.GetText()) {
            this.edtTBS1P7.SetColor(65280);
            this.edtTBS1P8.SetColor(255);
          } else {
            this.edtTBS1P8.SetColor(65280);
            this.edtTBS1P7.SetColor(255);
          };
        };
        if ($mod.ArrUTStatus[$mod.iCurrentTournamentPosition - 1] === "Stage 3") {
          this.edtTBS2P1.SetText(arrBrackets[1]);
          this.edtTBS2P2.SetText(arrBrackets[2]);
          this.edtTBS2P3.SetText(arrBrackets[3]);
          this.edtTBS2P4.SetText(arrBrackets[4]);
          this.edtTBS3P1.SetText(arrBrackets[6]);
          this.edtTBS3P2.SetText(arrBrackets[7]);
          if (this.edtTBS1P1.GetText() === this.edtTBS2P1.GetText()) {
            this.edtTBS1P1.SetColor(65280);
            this.edtTBS1P2.SetColor(255);
          } else {
            this.edtTBS1P2.SetColor(65280);
            this.edtTBS1P1.SetColor(255);
          };
          if (this.edtTBS1P3.GetText() === this.edtTBS2P2.GetText()) {
            this.edtTBS1P3.SetColor(65280);
            this.edtTBS1P4.SetColor(255);
          } else {
            this.edtTBS1P4.SetColor(65280);
            this.edtTBS1P3.SetColor(255);
          };
          if (this.edtTBS1P5.GetText() === this.edtTBS2P3.GetText()) {
            this.edtTBS1P5.SetColor(65280);
            this.edtTBS1P6.SetColor(255);
          } else {
            this.edtTBS1P6.SetColor(65280);
            this.edtTBS1P5.SetColor(255);
          };
          if (this.edtTBS1P7.GetText() === this.edtTBS2P4.GetText()) {
            this.edtTBS1P7.SetColor(65280);
            this.edtTBS1P8.SetColor(255);
          } else {
            this.edtTBS1P8.SetColor(65280);
            this.edtTBS1P7.SetColor(255);
          };
          if (this.edtTBS2P1.GetText() === this.edtTBS3P1.GetText()) {
            this.edtTBS2P1.SetColor(65280);
            this.edtTBS2P3.SetColor(255);
          } else {
            this.edtTBS2P3.SetColor(65280);
            this.edtTBS2P1.SetColor(255);
          };
          if (this.edtTBS2P2.GetText() === this.edtTBS3P2.GetText()) {
            this.edtTBS2P2.SetColor(65280);
            this.edtTBS2P4.SetColor(255);
          } else {
            this.edtTBS2P4.SetColor(65280);
            this.edtTBS2P2.SetColor(255);
          };
        };
        if ($mod.ArrUTStatus[$mod.iCurrentTournamentPosition - 1] === "Finished") {
          this.edtTBS2P1.SetText(arrBrackets[1]);
          this.edtTBS2P2.SetText(arrBrackets[2]);
          this.edtTBS2P3.SetText(arrBrackets[3]);
          this.edtTBS2P4.SetText(arrBrackets[4]);
          this.edtTBS3P1.SetText(arrBrackets[6]);
          this.edtTBS3P2.SetText(arrBrackets[7]);
          this.edtTBWinner.SetText(arrBrackets[9]);
          if (this.edtTBS1P1.GetText() === this.edtTBS2P1.GetText()) {
            this.edtTBS1P1.SetColor(65280);
            this.edtTBS1P2.SetColor(255);
          } else {
            this.edtTBS1P2.SetColor(65280);
            this.edtTBS1P1.SetColor(255);
          };
          if (this.edtTBS1P3.GetText() === this.edtTBS2P2.GetText()) {
            this.edtTBS1P3.SetColor(65280);
            this.edtTBS1P4.SetColor(255);
          } else {
            this.edtTBS1P4.SetColor(65280);
            this.edtTBS1P3.SetColor(255);
          };
          if (this.edtTBS1P5.GetText() === this.edtTBS2P3.GetText()) {
            this.edtTBS1P5.SetColor(65280);
            this.edtTBS1P6.SetColor(255);
          } else {
            this.edtTBS1P6.SetColor(65280);
            this.edtTBS1P5.SetColor(255);
          };
          if (this.edtTBS1P7.GetText() === this.edtTBS2P4.GetText()) {
            this.edtTBS1P7.SetColor(65280);
            this.edtTBS1P8.SetColor(255);
          } else {
            this.edtTBS1P8.SetColor(65280);
            this.edtTBS1P7.SetColor(255);
          };
          if (this.edtTBS2P1.GetText() === this.edtTBS3P1.GetText()) {
            this.edtTBS2P1.SetColor(65280);
            this.edtTBS2P3.SetColor(255);
          } else {
            this.edtTBS2P3.SetColor(65280);
            this.edtTBS2P1.SetColor(255);
          };
          if (this.edtTBS2P2.GetText() === this.edtTBS3P2.GetText()) {
            this.edtTBS2P2.SetColor(65280);
            this.edtTBS2P4.SetColor(255);
          } else {
            this.edtTBS2P4.SetColor(65280);
            this.edtTBS2P2.SetColor(255);
          };
          this.edtTBWinner.SetColor(55295);
          if (this.edtTBS3P1.GetText() === this.edtTBWinner.GetText()) {
            this.edtTBS3P1.SetColor(65280);
            this.edtTBS3P2.SetColor(255);
          } else {
            this.edtTBS3P2.SetColor(65280);
            this.edtTBS3P1.SetColor(255);
          };
        };
      };
    };
    this.LoadPastTournaments = function () {
      var i = 0;
      var iCount = 0;
      var iTop = 0;
      var tf = null;
      var bflag = false;
      var sName = "";
      iTop = 0;
      iCount = 0;
      for (var $l = 1, $end = $mod.iTournamentCount; $l <= $end; $l++) {
        i = $l;
        if ($mod.sCurrentUsersType === "O") {
          if (($mod.arrUTOrganiser[i - 1] === $mod.sCurrentUser) && ($mod.ArrUTStatus[i - 1] === "Finished")) {
            iCount += 1;
            $mod.arrPTKeys[iCount - 1] = $mod.arrUTkeys[i - 1];
            $mod.arrPTNames[iCount - 1] = $mod.arrUTName[i - 1];
            $mod.arrPTPositions[iCount - 1] = i;
          };
        };
        if ($mod.sCurrentUsersType === "P") {
          if (pas["System.SysUtils"].FileExists("TournamentInfo\\" + pas["System.SysUtils"].IntToStr($mod.arrUTkeys[i - 1]) + ".txt") && ($mod.ArrUTStatus[i - 1] === "Finished")) {
            pas["System.SysUtils"].AssignFile({get: function () {
                return tf;
              }, set: function (v) {
                tf = v;
              }},"TournamentInfo\\" + pas["System.SysUtils"].IntToStr($mod.arrUTkeys[i - 1]) + ".txt");
            pas["System.SysUtils"].Reset(tf);
            while (!pas["System.SysUtils"].Eof(tf) && (bflag === false)) {
              pas["System.SysUtils"].Readln(tf,{get: function () {
                  return sName;
                }, set: function (v) {
                  sName = v;
                }});
              if (sName === $mod.sCurrentUser) {
                bflag = true;
                iCount += 1;
                $mod.arrPTKeys[iCount - 1] = $mod.arrUTkeys[i - 1];
                $mod.arrPTNames[iCount - 1] = $mod.arrUTName[i - 1];
                $mod.arrPTPositions[iCount - 1] = i;
              };
            };
            pas["System.SysUtils"].CloseFile(tf);
          };
        };
      };
      $mod.iPastTournamentCount = iCount;
      for (var $l1 = 1, $end1 = iCount; $l1 <= $end1; $l1++) {
        i = $l1;
        $mod.arrPTEdits[i - 1] = pas["Vcl.StdCtrls"].TEdit.$create("Create$1",[$mod.frmmain]);
        var $with = $mod.arrPTEdits[i - 1];
        $with.SetParent(this.scrlbxPastTournament);
        $with.SetAutoSize(false);
        $with.SetReadOnly(true);
        $with.Font.SetSize(18);
        $with.Font.SetName("Arial");
        $with.Font.SetStyle(rtl.createSet(pas["Vcl.Graphics"].TFontStyle.fsBold));
        $with.SetHeight(42);
        $with.SetWidth(235);
        $with.SetLeft(0);
        $with.SetTop(iTop);
        $with.SetText($mod.arrPTNames[i - 1]);
        $mod.arrPTViewbtn[i - 1] = pas["Vcl.StdCtrls"].TButton.$create("Create$1",[$mod.frmmain]);
        var $with1 = $mod.arrPTViewbtn[i - 1];
        $with1.SetParent(this.scrlbxPastTournament);
        $with1.SetHeight(42);
        $with1.SetWidth(105);
        $with1.FName = "btnPTView" + pas["System.SysUtils"].IntToStr($mod.arrPTPositions[i - 1]);
        $with1.Font.SetSize(25);
        $with1.Font.SetName("Arial");
        $with1.Font.SetStyle(rtl.createSet(pas["Vcl.Graphics"].TFontStyle.fsBold));
        $with1.SetCaption("View");
        $with1.SetLeft(236);
        $with1.SetTop(iTop);
        $with1.FTag = $mod.arrPTKeys[i - 1];
        $with1.OnClick = rtl.createCallback(this,"ViewPT");
        iTop += 48;
        if (iTop > 250) {
          this.imgPTBG.SetHeight(this.imgPTBG.GetHeight() + 48);
          this.scrlbxPastTournament.VertScrollBar.SetR(this.scrlbxPastTournament.VertScrollBar.GetR() + 48);
        };
      };
    };
    this.StoreAllTournaments = function () {
      var iCount = 0;
      iCount = 0;
      pas.TournamentSort_u.frmTournamentSort.rgpTournamentType.SetIdx(0);
      pas.TournamentSort_u.frmTournamentSort.rgpTournamentPublic.SetIdx(0);
      pas.TournamentSort_u.frmTournamentSort.rgpTournamentAscDesc.SetIdx(0);
      this.SwitchDBToTournaments();
      this.ADOMain.SetSort("Tourkey ASC");
      this.ADOMain.First();
      while (!this.ADOMain.GetEof()) {
        iCount += 1;
        $mod.arrUTkeys[iCount - 1] = this.ADOMain.GetInt("TourKey");
        $mod.arrUTName[iCount - 1] = this.ADOMain.GetStr("TournamentName");
        $mod.arrUTDate[iCount - 1] = this.ADOMain.GetDt("TournamentDate");
        $mod.arrUTPlayercount[iCount - 1] = this.ADOMain.GetInt("Currentplayercount") / this.ADOMain.GetInt("Maxplayercount");
        $mod.arrUTTimecontrolincrement[iCount - 1] = this.ADOMain.GetInt("TimeControlIncrement");
        $mod.arrUTTimecontrolTime[iCount - 1] = this.ADOMain.GetInt("TimeControlTime");
        $mod.arrUTVariant[iCount - 1] = this.ADOMain.GetStr("Variant");
        $mod.arrUTLocation[iCount - 1] = this.ADOMain.GetStr("Location");
        $mod.arrUTMaxplayercount[iCount - 1] = this.ADOMain.GetInt("MaxPlayerCount");
        $mod.ArrUTCurrentPlayercount[iCount - 1] = this.ADOMain.GetInt("CurrentplayerCount");
        $mod.arrUTLogoExtension[iCount - 1] = this.ADOMain.GetStr("LogoExtension");
        if (this.ADOMain.GetValue("Password") != pas["System.Variants"].Null()) {
          $mod.arrUTPassword[iCount - 1] = this.ADOMain.GetStr("Password")}
         else $mod.arrUTPassword[iCount - 1] = "";
        $mod.arrUTOrganiser[iCount - 1] = this.ADOMain.GetStr("Organiser");
        $mod.ArrUTStatus[iCount - 1] = this.ADOMain.GetStr("Status");
        $mod.arrUTTemplates[iCount - 1] = this.ADOMain.GetStr("TournamentTemplate");
        this.ADOMain.Next();
      };
      $mod.iTournamentCount = iCount;
    };
    this.ViewPT = function (Sender) {
      var i = 0;
      var sName = "";
      sName = rtl.as(Sender,pas["Vcl.StdCtrls"].TButton).FName;
      this.imgPTBG.SetHeight(277);
      this.scrlbxPastTournament.VertScrollBar.SetR(255);
      pas.System.Delete({get: function () {
          return sName;
        }, set: function (v) {
          sName = v;
        }},1,9);
      $mod.iCurrentTournamentPosition = pas["System.SysUtils"].StrToInt(sName);
      $mod.iCurrentTournamentKey = rtl.as(Sender,pas["Vcl.StdCtrls"].TButton).FTag;
      this.ViewTournament(rtl.as(Sender,pas["Vcl.StdCtrls"].TButton).FTag);
      for (var $l = 1, $end = $mod.iPastTournamentCount; $l <= $end; $l++) {
        i = $l;
        rtl.free($mod.arrPTEdits,i - 1);
        rtl.free($mod.arrPTViewbtn,i - 1);
      };
    };
    this.DisplayUpcomingTournaments = function (iPosition) {
      this.lblUTDate1.SetCaption(pas["System.SysUtils"].DateToStr($mod.arrUTDate[iPosition - 1]));
      this.lblUTTourName1.SetCaption($mod.arrUTName[iPosition - 1]);
      this.lblUTPlayercount1.SetCaption(pas["System.SysUtils"].IntToStr($mod.ArrUTCurrentPlayercount[iPosition - 1]) + " " + pas["System.SysUtils"].IntToStr($mod.arrUTMaxplayercount[iPosition - 1]));
      if ($mod.arrUTPassword[iPosition - 1] === "") {
        this.lblUTPassword1.SetCaption("No Password")}
       else this.lblUTPassword1.SetCaption("Password");
      if ($mod.arrUTLogoExtension[iPosition - 1] === "DNE") {
        this.imgUTBanner1.FPicture.LoadFromFile("NoBanner.png")}
       else this.imgUTBanner1.FPicture.LoadFromFile("TournamentInfo\\" + pas["System.SysUtils"].IntToStr($mod.arrUTkeys[iPosition - 1]) + "." + $mod.arrUTLogoExtension[iPosition - 1]);
      if ($mod.arrUTPlayercount[iPosition - 1] <= 0.5) {
        this.lblUTView1.SetCaption("View");
        this.lblUTView1.Font.SetColor(65280);
        this.lblUTPlayercount1.Font.SetColor(65280);
        this.lblUTPlayercountbracket1.Font.SetColor(65280);
      };
      if (($mod.arrUTPlayercount[iPosition - 1] > 0.5) && ($mod.arrUTPlayercount[iPosition - 1] <= 0.8)) {
        this.lblUTView1.SetCaption("View");
        this.lblUTView1.Font.SetColor(0x4080FF);
        this.lblUTPlayercount1.Font.SetColor(0x4080FF);
        this.lblUTPlayercountbracket1.Font.SetColor(0x4080FF);
      };
      if (($mod.arrUTPlayercount[iPosition - 1] > 0.8) && ($mod.arrUTPlayercount[iPosition - 1] <= 0.99)) {
        this.lblUTView1.SetCaption("View");
        this.lblUTView1.Font.SetColor(255);
        this.lblUTPlayercount1.Font.SetColor(255);
        this.lblUTPlayercountbracket1.Font.SetColor(255);
      };
      if ($mod.arrUTPlayercount[iPosition - 1] === 1) {
        this.lblUTView1.SetCaption("Full");
        this.lblUTView1.Font.SetColor(255);
        this.lblUTPlayercount1.Font.SetColor(255);
        this.lblUTPlayercountbracket1.Font.SetColor(255);
      };
      this.lblUTDate2.SetCaption(pas["System.SysUtils"].DateToStr($mod.arrUTDate[(iPosition + 1) - 1]));
      this.lblUTTourName2.SetCaption($mod.arrUTName[(iPosition + 1) - 1]);
      this.lblUTPlayercount2.SetCaption(pas["System.SysUtils"].IntToStr($mod.ArrUTCurrentPlayercount[(iPosition + 1) - 1]) + " " + pas["System.SysUtils"].IntToStr($mod.arrUTMaxplayercount[(iPosition + 1) - 1]));
      if ($mod.arrUTPassword[(iPosition + 1) - 1] === "") {
        this.lblUTPassword2.SetCaption("No Password")}
       else this.lblUTPassword2.SetCaption("Password");
      if ($mod.arrUTLogoExtension[(iPosition + 1) - 1] === "DNE") {
        this.imgUTBanner2.FPicture.LoadFromFile("NoBanner.png")}
       else this.imgUTBanner2.FPicture.LoadFromFile("TournamentInfo\\" + pas["System.SysUtils"].IntToStr($mod.arrUTkeys[(iPosition + 1) - 1]) + "." + $mod.arrUTLogoExtension[(iPosition + 1) - 1]);
      if ($mod.arrUTPlayercount[(iPosition + 1) - 1] <= 0.5) {
        this.lblUTView2.SetCaption("View");
        this.lblUTView2.Font.SetColor(65280);
        this.lblUTPlayercount2.Font.SetColor(65280);
        this.lblUTPlayercountbracket2.Font.SetColor(65280);
      };
      if (($mod.arrUTPlayercount[(iPosition + 1) - 1] > 0.5) && ($mod.arrUTPlayercount[(iPosition + 1) - 1] <= 0.8)) {
        this.lblUTView2.SetCaption("View");
        this.lblUTView2.Font.SetColor(0x4080FF);
        this.lblUTPlayercount2.Font.SetColor(0x4080FF);
        this.lblUTPlayercountbracket2.Font.SetColor(0x4080FF);
      };
      if (($mod.arrUTPlayercount[(iPosition + 1) - 1] > 0.8) && ($mod.arrUTPlayercount[(iPosition + 1) - 1] <= 0.99)) {
        this.lblUTView2.SetCaption("View");
        this.lblUTView2.Font.SetColor(255);
        this.lblUTPlayercount2.Font.SetColor(255);
        this.lblUTPlayercountbracket2.Font.SetColor(255);
      };
      if ($mod.arrUTPlayercount[(iPosition + 1) - 1] === 1) {
        this.lblUTView2.SetCaption("Full");
        this.lblUTView2.Font.SetColor(255);
        this.lblUTPlayercount2.Font.SetColor(255);
        this.lblUTPlayercountbracket2.Font.SetColor(255);
      };
      this.lblUTDate3.SetCaption(pas["System.SysUtils"].DateToStr($mod.arrUTDate[(iPosition + 2) - 1]));
      this.lblUTTourName3.SetCaption($mod.arrUTName[(iPosition + 2) - 1]);
      this.lblUTPlayerCount3.SetCaption(pas["System.SysUtils"].IntToStr($mod.ArrUTCurrentPlayercount[(iPosition + 2) - 1]) + " " + pas["System.SysUtils"].IntToStr($mod.arrUTMaxplayercount[(iPosition + 2) - 1]));
      if ($mod.arrUTPassword[(iPosition + 2) - 1] === "") {
        this.lblUTPassword3.SetCaption("No Password")}
       else this.lblUTPassword3.SetCaption("Password");
      if ($mod.arrUTLogoExtension[(iPosition + 2) - 1] === "DNE") {
        this.imgUTBanner3.FPicture.LoadFromFile("NoBanner.png")}
       else this.imgUTBanner3.FPicture.LoadFromFile("TournamentInfo\\" + pas["System.SysUtils"].IntToStr($mod.arrUTkeys[(iPosition + 2) - 1]) + "." + $mod.arrUTLogoExtension[(iPosition + 2) - 1]);
      if ($mod.arrUTPlayercount[(iPosition + 2) - 1] <= 0.5) {
        this.lblUTView3.SetCaption("View");
        this.lblUTView3.Font.SetColor(65280);
        this.lblUTPlayerCount3.Font.SetColor(65280);
        this.lblUTPlayercountbracket3.Font.SetColor(65280);
      };
      if (($mod.arrUTPlayercount[(iPosition + 2) - 1] > 0.5) && ($mod.arrUTPlayercount[(iPosition + 2) - 1] <= 0.8)) {
        this.lblUTView3.SetCaption("View");
        this.lblUTView3.Font.SetColor(0x4080FF);
        this.lblUTPlayerCount3.Font.SetColor(0x4080FF);
        this.lblUTPlayercountbracket3.Font.SetColor(0x4080FF);
      };
      if (($mod.arrUTPlayercount[(iPosition + 2) - 1] > 0.8) && ($mod.arrUTPlayercount[(iPosition + 2) - 1] <= 0.99)) {
        this.lblUTView3.SetCaption("View");
        this.lblUTView3.Font.SetColor(255);
        this.lblUTPlayerCount3.Font.SetColor(255);
        this.lblUTPlayercountbracket3.Font.SetColor(255);
      };
      if ($mod.arrUTPlayercount[(iPosition + 2) - 1] === 1) {
        this.lblUTView3.SetCaption("Full");
        this.lblUTView3.Font.SetColor(255);
        this.lblUTPlayerCount3.Font.SetColor(255);
        this.lblUTPlayercountbracket3.Font.SetColor(255);
      };
    };
    this.ViewTournament = function (iTournamentKey) {
      var tf = null;
      var bflag = false;
      var i = 0;
      var k = 0;
      var z = 0;
      var iTourPosition = 0;
      var iCount = 0;
      var itemp = 0;
      var stemp = "";
      $mod.iCurrentTournamentKey = iTournamentKey;
      for (i = 1; i <= 8; i++) {
        $mod.arrPlayersList[i - 1] = "";
        $mod.arrPlayersListRatings[i - 1] = 0;
      };
      pas["System.SysUtils"].AssignFile({get: function () {
          return tf;
        }, set: function (v) {
          tf = v;
        }},"TournamentInfo\\" + pas["System.SysUtils"].IntToStr(iTournamentKey) + ".txt");
      if (!pas["System.SysUtils"].FileExists("TournamentInfo\\" + pas["System.SysUtils"].IntToStr($mod.iCurrentTournamentKey) + ".txt")) {
        pas["System.SysUtils"].Rewrite(tf);
      };
      pas["System.SysUtils"].Reset(tf);
      i = 0;
      bflag = false;
      while (!pas["System.SysUtils"].Eof(tf)) {
        i += 1;
        pas["System.SysUtils"].Readln(tf,{a: i - 1, p: $mod.arrPlayersList, get: function () {
            return this.p[this.a];
          }, set: function (v) {
            this.p[this.a] = v;
          }});
        if ($mod.arrPlayersList[i - 1] === $mod.sCurrentUser) bflag = true;
      };
      pas["System.SysUtils"].CloseFile(tf);
      if ($mod.sCurrentUsersType === "P") {
        if (bflag === false) this.btnVTPlayersList.SetCaption("Join");
        if (bflag === true) this.btnVTPlayersList.SetCaption("Leave");
      } else this.btnVTPlayersList.SetCaption("Results");
      if (($mod.sCurrentUsersType === "P") && ($mod.ArrUTStatus[$mod.iCurrentTournamentPosition - 1] !== "Not started")) {
        for (var $l = 1, $end = $mod.arrUTMaxplayercount[$mod.iCurrentTournamentPosition - 1]; $l <= $end; $l++) {
          z = $l;
          if ($mod.arrPlayersList[z - 1] === $mod.sCurrentUser) {
            this.btnVTPlayersList.SetCaption("Results");
          };
        };
      };
      iCount = 0;
      for (var $l1 = 1, $end1 = i; $l1 <= $end1; $l1++) {
        iCount = $l1;
        this.SwitchDBToUsers();
        this.ADOMain.First();
        bflag = false;
        while (!this.ADOMain.GetEof() && (bflag === false)) {
          if (this.ADOMain.GetStr("Username") === $mod.arrPlayersList[iCount - 1]) {
            bflag = true;
            $mod.arrPlayersListRatings[iCount - 1] = this.ADOMain.GetInt("OTBRating");
          };
          this.ADOMain.Next();
        };
      };
      iTourPosition = $mod.iCurrentTournamentPosition;
      for (var $l2 = i + 1, $end2 = $mod.arrUTMaxplayercount[iTourPosition - 1]; $l2 <= $end2; $l2++) {
        k = $l2;
        $mod.arrPlayersList[k - 1] = "";
      };
      for (var $l3 = 1, $end3 = $mod.arrUTMaxplayercount[iTourPosition - 1] - 1; $l3 <= $end3; $l3++) {
        i = $l3;
        for (var $l4 = i + 1, $end4 = $mod.arrUTMaxplayercount[iTourPosition - 1]; $l4 <= $end4; $l4++) {
          k = $l4;
          if ($mod.arrPlayersListRatings[i - 1] < $mod.arrPlayersListRatings[k - 1]) {
            itemp = $mod.arrPlayersListRatings[i - 1];
            $mod.arrPlayersListRatings[i - 1] = $mod.arrPlayersListRatings[k - 1];
            $mod.arrPlayersListRatings[k - 1] = itemp;
            stemp = $mod.arrPlayersList[i - 1];
            $mod.arrPlayersList[i - 1] = $mod.arrPlayersList[k - 1];
            $mod.arrPlayersList[k - 1] = stemp;
          };
        };
      };
      this.ADOMain.First();
      for (i = 1; i <= 8; i++) {
        this.ADOMain.First();
        bflag = false;
        while (!this.ADOMain.GetEof() && (bflag === false)) {
          if (i <= $mod.arrUTMaxplayercount[iTourPosition - 1]) {
            if ($mod.arrPlayersList[i - 1] === "") {
              bflag = true;
              rtl.as(this.FindComponent("lblVTRating" + pas["System.SysUtils"].IntToStr(i)),pas["Vcl.StdCtrls"].TLabel).SetCaption("");
              rtl.as(this.FindComponent("edtVTPlayer" + pas["System.SysUtils"].IntToStr(i)),pas["Vcl.StdCtrls"].TEdit).SetText("");
            } else {
              if (pas["System.SysUtils"].UpperCase(this.ADOMain.GetStr("Username")) === pas["System.SysUtils"].UpperCase($mod.arrPlayersList[i - 1])) {
                bflag = true;
                rtl.as(this.FindComponent("lblVTRating" + pas["System.SysUtils"].IntToStr(i)),pas["Vcl.StdCtrls"].TLabel).SetCaption(this.ADOMain.GetStr("OTBRating"));
                rtl.as(this.FindComponent("edtVTPlayer" + pas["System.SysUtils"].IntToStr(i)),pas["Vcl.StdCtrls"].TEdit).SetText(" " + $mod.arrPlayersList[i - 1]);
              };
            };
          } else {
            bflag = true;
            rtl.as(this.FindComponent("lblVTNumber" + pas["System.SysUtils"].IntToStr(i)),pas["Vcl.StdCtrls"].TLabel).SetCaption("-");
            rtl.as(this.FindComponent("lblVTRating" + pas["System.SysUtils"].IntToStr(i)),pas["Vcl.StdCtrls"].TLabel).SetCaption("----");
            rtl.as(this.FindComponent("edtVTPlayer" + pas["System.SysUtils"].IntToStr(i)),pas["Vcl.StdCtrls"].TEdit).SetText("--------------");
          };
          this.ADOMain.Next();
        };
      };
      bflag = false;
      this.lblVTName.SetCaption($mod.arrUTName[iTourPosition - 1]);
      this.lblVTDate.SetCaption(pas["System.SysUtils"].DateToStr($mod.arrUTDate[iTourPosition - 1]));
      this.lblVTVariant.SetCaption($mod.arrUTVariant[iTourPosition - 1]);
      this.lblVTTimeControl.SetCaption(pas["System.SysUtils"].IntToStr($mod.arrUTTimecontrolTime[iTourPosition - 1]) + " + " + pas["System.SysUtils"].IntToStr($mod.arrUTTimecontrolincrement[iTourPosition - 1]));
      this.lblVTLocation.SetCaption($mod.arrUTLocation[iTourPosition - 1]);
      if ($mod.arrUTLogoExtension[iTourPosition - 1] !== "DNE") {
        this.imgVTBanner.FPicture.LoadFromFile("TournamentInfo\\" + pas["System.SysUtils"].IntToStr(iTournamentKey) + "." + $mod.arrUTLogoExtension[iTourPosition - 1])}
       else this.imgVTBanner.SetPicture(null);
      this.imgVTBG.FPicture.LoadFromFile("TournamentTemplateBG" + $mod.arrUTTemplates[iTourPosition - 1] + ".png");
      var $tmp = pas["System.SysUtils"].StrToInt($mod.arrUTTemplates[iTourPosition - 1]);
      if ($tmp === 1) {
        this.lblVTName.Font.SetColor(12632256);
        this.lblVTTimeControl.Font.SetColor(12632256);
        this.lblVTLocation.Font.SetColor(12632256);
        this.lblVTVariant.Font.SetColor(12632256);
        this.lblVTDate.Font.SetColor(12632256);
      } else if ($tmp === 2) {
        this.lblVTName.Font.SetColor(0x80FF);
        this.lblVTTimeControl.Font.SetColor(0x80FF);
        this.lblVTLocation.Font.SetColor(0x80FF);
        this.lblVTVariant.Font.SetColor(0x80FF);
        this.lblVTDate.Font.SetColor(0x80FF);
      } else if ($tmp === 3) {
        this.lblVTName.Font.SetColor(0xD3060D);
        this.lblVTTimeControl.Font.SetColor(0xD3060D);
        this.lblVTLocation.Font.SetColor(0xD3060D);
        this.lblVTVariant.Font.SetColor(0xD3060D);
        this.lblVTDate.Font.SetColor(0xD3060D);
      };
      this.pcmain.SetActivePage(this.tsTournamentList);
    };
    this.SortTournaments = function () {
    };
    this.SwitchDBToUsers = function () {
      this.ADOMain.SetActive(false);
      this.ADOMain.SetTable("Users");
      this.ADOMain.SetActive(true);
    };
    this.SwitchDBToRoleRequests = function () {
      this.ADOMain.SetActive(false);
      this.ADOMain.SetTable("RoleRequests");
      this.ADOMain.SetActive(true);
    };
    this.SwitchDBToTournaments = function () {
      this.ADOMain.SetActive(false);
      this.ADOMain.SetTable("Tournaments");
      this.ADOMain.SetActive(true);
    };
    this.CleanSignUpPage = function () {
      this.edtSUUsername.SetText("");
      this.edtSUFirstName.SetText("");
      this.edtSULastName.SetText("");
      this.edtSUOtbRating.SetText("");
      this.edtSUPassword.SetText("");
      this.edtSUConfPassword.SetText("");
    };
    this.CleanUpCTPage = function () {
      this.edtCTTournamentName.Clear();
      this.edtCTTournamentVariant.Clear();
      this.edtCTtournamentLocation.Clear();
      this.scrlbxCT.VertScrollBar.SetP(0);
      pas.choosetimecontrol_u.frmChooseTimeControl.sedInitialTime.SetV(1);
      pas.choosetimecontrol_u.frmChooseTimeControl.sedIncrement.SetV(0);
      this.cbxCTMaxPlayers.SetIdx(-1);
      pas.TourPassword_u.frmTourPassword.edtTourPassword.Clear();
      this.dlgOpenPic1.FFile = "";
      this.imgCTBanner.SetPicture(null);
      this.dtpCTTournamentDate.SetDate(pas["System.SysUtils"].Now());
      this.imgctPreviewBG.FPicture.LoadFromFile("TournamentTemplatebg1.png");
      $mod.cChosenTemplate = "1";
    };
    this.CleanUpLIPage = function () {
      this.edtLIUsername.Clear();
      this.edtLIPassword.Clear();
    };
    this.EncryptPassword = function (sRealPass) {
      var Result = "";
      var cChar = "\x00";
      var sEncryptedPassword = "";
      var i = 0;
      var iOrd = 0;
      sEncryptedPassword = "";
      for (var $l = 1, $end = sRealPass.length; $l <= $end; $l++) {
        i = $l;
        iOrd = sRealPass.charCodeAt(i - 1) + 1;
        cChar = String.fromCharCode(iOrd);
        sEncryptedPassword = sEncryptedPassword + cChar;
      };
      Result = sEncryptedPassword;
      return Result;
    };
    this.DecryptPassword = function (sEncryptedPass) {
      var Result = "";
      var cChar = "\x00";
      var sRealPass = "";
      var i = 0;
      var iOrd = 0;
      sRealPass = "";
      for (var $l = 1, $end = sEncryptedPass.length; $l <= $end; $l++) {
        i = $l;
        iOrd = sEncryptedPass.charCodeAt(i - 1) - 1;
        cChar = String.fromCharCode(iOrd);
        sRealPass = sRealPass + cChar;
      };
      Result = sRealPass;
      return Result;
    };
  });
  this.frmmain = null;
  this.sCurrentUser = "";
  this.sCurrentUsersType = "";
  this.iCurrentTournamentKey = 0;
  this.iCurrentTournamentPosition = 0;
  this.iPastTournamentCount = 0;
  this.arrPTPositions = rtl.arraySetLength(null,0,100);
  this.arrPTKeys = rtl.arraySetLength(null,0,100);
  this.arrPTNames = rtl.arraySetLength(null,"",100);
  this.arrPTEdits = rtl.arraySetLength(null,null,100);
  this.arrPTViewbtn = rtl.arraySetLength(null,null,100);
  this.arrPlayersList = rtl.arraySetLength(null,"",16);
  this.arrPlayersListRatings = rtl.arraySetLength(null,0,8);
  this.arrUTTemplates = rtl.arraySetLength(null,"",250);
  this.arrUTkeys = rtl.arraySetLength(null,0,250);
  this.arrUTName = rtl.arraySetLength(null,"",250);
  this.arrUTDate = rtl.arraySetLength(null,0.0,250);
  this.arrUTPlayercount = rtl.arraySetLength(null,0.0,250);
  this.arrUTTimecontrolTime = rtl.arraySetLength(null,0,250);
  this.arrUTTimecontrolincrement = rtl.arraySetLength(null,0,250);
  this.arrUTVariant = rtl.arraySetLength(null,"",250);
  this.arrUTLocation = rtl.arraySetLength(null,"",250);
  this.arrUTMaxplayercount = rtl.arraySetLength(null,0,250);
  this.ArrUTCurrentPlayercount = rtl.arraySetLength(null,0,250);
  this.arrUTLogoExtension = rtl.arraySetLength(null,"",250);
  this.arrUTPassword = rtl.arraySetLength(null,"",250);
  this.arrUTOrganiser = rtl.arraySetLength(null,"",250);
  this.ArrUTStatus = rtl.arraySetLength(null,"",250);
  this.iUTSortBy = 0;
  this.iUTPrivate = 0;
  this.iUTAscDesc = 0;
  this.iTournamentCount = 0;
  this.iUpcomingTournamentsPosition = 0;
  this.cChosenTemplate = "\x00";
},["AboutPage_u","ContactUs_u"]);
rtl.module("program",["System","System.Classes","System.SysUtils","Vcl.Graphics","Vcl.Controls","Vcl.Forms","Vcl.Dialogs","Vcl.ExtCtrls","Vcl.StdCtrls","Vcl.Buttons","Vcl.ComCtrls","Vcl.ExtDlgs","Vcl.Samples.Spin","Vcl.DBGrids","Data.DB","Data.Win.ADODB","Pat_u","Templates_u","choosetimecontrol_u","TourPassword_u","TournamentSort_u","AboutPage_u","ContactUs_u"],function () {
  "use strict";
  var $mod = this;
  this.Init = function (h, s) {
    VCL.init(h, JSON.parse(s));
  };
  this.Place = function (h, parent, s) {
    VCL.parent(h, parent); VCL.init(h, JSON.parse(s));
  };
  this.Build = function () {
    pas.Pat_u.frmmain = pas.Pat_u.Tfrmmain.$create("Create$1",[null]);
    pas.Pat_u.frmmain.FName = "frmmain";
    $mod.Init(pas.Pat_u.frmmain.H,'{"w": 709, "h": 456, "text": "Chess Management Made Easy", "color": 15790320, "fontPx": 12, "fontName": "Segoe UI"}');
    pas.Pat_u.frmmain.OnActivate = rtl.createCallback(pas.Pat_u.frmmain,"FormActivate");
    pas.Pat_u.frmmain.pcmain = pas["Vcl.ComCtrls"].TPageControl.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.pcmain.FName = "pcmain";
    $mod.Place(pas.Pat_u.frmmain.pcmain.H,pas.Pat_u.frmmain.H,'{"x": 0, "y": -23, "w": 708, "h": 479}');
    pas.Pat_u.frmmain.tsHello = pas["Vcl.ComCtrls"].TTabSheet.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.tsHello.FName = "tsHello";
    $mod.Place(pas.Pat_u.frmmain.tsHello.H,pas.Pat_u.frmmain.pcmain.H,'{"x": 4, "y": 24, "w": 700, "h": 451}');
    pas.Pat_u.frmmain.imgBG1 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.imgBG1.FName = "imgBG1";
    $mod.Place(pas.Pat_u.frmmain.imgBG1.H,pas.Pat_u.frmmain.tsHello.H,'{"x": -2, "y": 0, "w": 702, "h": 451, "pic": "dfm_frmmain_imgbg1", "stretch": true}');
    pas.Pat_u.frmmain.lblHello1 = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.lblHello1.FName = "lblHello1";
    $mod.Place(pas.Pat_u.frmmain.lblHello1.H,pas.Pat_u.frmmain.tsHello.H,'{"x": 0, "y": 66, "w": 700, "h": 41, "autosize": false, "text": "Chess Management", "fontPx": 35, "fontName": "Arial", "fontColor": 12632256, "bold": true, "underline": false, "center": true}');
    pas.Pat_u.frmmain.lblHello2 = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.lblHello2.FName = "lblHello2";
    $mod.Place(pas.Pat_u.frmmain.lblHello2.H,pas.Pat_u.frmmain.tsHello.H,'{"x": 0, "y": 110, "w": 700, "h": 36, "autosize": false, "text": "Made Easy", "fontPx": 27, "fontName": "Arial", "fontColor": 16777215, "bold": true, "underline": false, "center": true}');
    pas.Pat_u.frmmain.lblHelloLI = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.lblHelloLI.FName = "lblHelloLI";
    $mod.Place(pas.Pat_u.frmmain.lblHelloLI.H,pas.Pat_u.frmmain.tsHello.H,'{"x": 240, "y": 303, "w": 225, "h": 43, "autosize": false, "text": "Login", "fontPx": 37, "fontName": "Arial", "fontColor": 12632256, "bold": true, "underline": false, "center": true}');
    pas.Pat_u.frmmain.lblHelloLI.OnClick = rtl.createCallback(pas.Pat_u.frmmain,"lblHelloLIClick");
    pas.Pat_u.frmmain.lblHelloSU = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.lblHelloSU.FName = "lblHelloSU";
    $mod.Place(pas.Pat_u.frmmain.lblHelloSU.H,pas.Pat_u.frmmain.tsHello.H,'{"x": 240, "y": 383, "w": 225, "h": 43, "autosize": false, "text": "Sign Up", "fontPx": 37, "fontName": "Arial", "fontColor": 12632256, "bold": true, "underline": false, "center": true}');
    pas.Pat_u.frmmain.lblHelloSU.OnClick = rtl.createCallback(pas.Pat_u.frmmain,"lblHelloSUClick");
    pas.Pat_u.frmmain.tsSignUp = pas["Vcl.ComCtrls"].TTabSheet.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.tsSignUp.FName = "tsSignUp";
    $mod.Place(pas.Pat_u.frmmain.tsSignUp.H,pas.Pat_u.frmmain.pcmain.H,'{"x": 4, "y": 24, "w": 700, "h": 451}');
    pas.Pat_u.frmmain.imgBG2 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.imgBG2.FName = "imgBG2";
    $mod.Place(pas.Pat_u.frmmain.imgBG2.H,pas.Pat_u.frmmain.tsSignUp.H,'{"x": 0, "y": 0, "w": 700, "h": 449, "pic": "dfm_frmmain_imgbg2", "stretch": true}');
    pas.Pat_u.frmmain.lblSUContinue = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.lblSUContinue.FName = "lblSUContinue";
    $mod.Place(pas.Pat_u.frmmain.lblSUContinue.H,pas.Pat_u.frmmain.tsSignUp.H,'{"x": 262, "y": 391, "w": 185, "h": 44, "autosize": false, "text": "Continue", "fontPx": 37, "fontName": "Arial", "fontColor": 16777215, "bold": true, "underline": false, "center": true}');
    pas.Pat_u.frmmain.lblSUContinue.OnClick = rtl.createCallback(pas.Pat_u.frmmain,"lblSUContinueClick");
    pas.Pat_u.frmmain.imgBack1 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.imgBack1.FName = "imgBack1";
    $mod.Place(pas.Pat_u.frmmain.imgBack1.H,pas.Pat_u.frmmain.tsSignUp.H,'{"x": 3, "y": 3, "w": 62, "h": 30, "pic": "dfm_frmmain_imgback1", "stretch": true, "proportional": true}');
    pas.Pat_u.frmmain.imgBack1.OnClick = rtl.createCallback(pas.Pat_u.frmmain,"imgBack1Click");
    pas.Pat_u.frmmain.lblAlreadyHaveAccount = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.lblAlreadyHaveAccount.FName = "lblAlreadyHaveAccount";
    $mod.Place(pas.Pat_u.frmmain.lblAlreadyHaveAccount.H,pas.Pat_u.frmmain.tsSignUp.H,'{"x": 205, "y": 94, "w": 198, "h": 19, "text": "Already have an account?", "fontPx": 16, "fontName": "Arial", "fontColor": 16777215, "bold": true, "underline": false}');
    pas.Pat_u.frmmain.edtSUFirstName = pas["Vcl.StdCtrls"].TEdit.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.edtSUFirstName.FName = "edtSUFirstName";
    $mod.Place(pas.Pat_u.frmmain.edtSUFirstName.H,pas.Pat_u.frmmain.tsSignUp.H,'{"x": 161, "y": 175, "w": 178, "h": 27, "maxLength": 15, "textHint": "First Name", "autosize": false, "color": 4270879, "fontPx": 19, "fontName": "Arial", "fontColor": 12632256, "bold": true, "underli' + 'ne": false}');
    pas.Pat_u.frmmain.edtSUFirstName.OnChange = rtl.createCallback(pas.Pat_u.frmmain,"edtSUFirstNameChange");
    pas.Pat_u.frmmain.edtSUFirstName.OnKeyDown = rtl.createCallback(pas.Pat_u.frmmain,"edtSUUsernameKeyDown");
    pas.Pat_u.frmmain.edtSULastName = pas["Vcl.StdCtrls"].TEdit.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.edtSULastName.FName = "edtSULastName";
    $mod.Place(pas.Pat_u.frmmain.edtSULastName.H,pas.Pat_u.frmmain.tsSignUp.H,'{"x": 355, "y": 174, "w": 178, "h": 28, "maxLength": 15, "textHint": "Last Name", "autosize": false, "color": 4270879, "fontPx": 19, "fontName": "Arial", "fontColor": 12632256, "bold": true, "underlin' + 'e": false}');
    pas.Pat_u.frmmain.edtSULastName.OnChange = rtl.createCallback(pas.Pat_u.frmmain,"edtSULastNameChange");
    pas.Pat_u.frmmain.edtSULastName.OnKeyDown = rtl.createCallback(pas.Pat_u.frmmain,"edtSUUsernameKeyDown");
    pas.Pat_u.frmmain.edtSUUsername = pas["Vcl.StdCtrls"].TEdit.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.edtSUUsername.FName = "edtSUUsername";
    $mod.Place(pas.Pat_u.frmmain.edtSUUsername.H,pas.Pat_u.frmmain.tsSignUp.H,'{"x": 162, "y": 121, "w": 371, "h": 28, "maxLength": 20, "textHint": "Username", "autosize": false, "color": 4271135, "fontPx": 19, "fontName": "Arial", "fontColor": 12632256, "bold": true, "underline' + '": false}');
    pas.Pat_u.frmmain.edtSUUsername.OnChange = rtl.createCallback(pas.Pat_u.frmmain,"edtSUUsernameChange");
    pas.Pat_u.frmmain.edtSUUsername.OnKeyDown = rtl.createCallback(pas.Pat_u.frmmain,"edtSUUsernameKeyDown");
    pas.Pat_u.frmmain.edtSUPassword = pas["Vcl.StdCtrls"].TEdit.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.edtSUPassword.FName = "edtSUPassword";
    $mod.Place(pas.Pat_u.frmmain.edtSUPassword.H,pas.Pat_u.frmmain.tsSignUp.H,'{"x": 162, "y": 284, "w": 371, "h": 29, "maxLength": 25, "textHint": "Password", "autosize": false, "password": true, "color": 4270879, "fontPx": 19, "fontName": "Arial", "fontColor": 12632256, "bold"' + ': true, "underline": false}');
    pas.Pat_u.frmmain.edtSUPassword.OnChange = rtl.createCallback(pas.Pat_u.frmmain,"edtSUPasswordChange");
    pas.Pat_u.frmmain.edtSUPassword.OnKeyDown = rtl.createCallback(pas.Pat_u.frmmain,"edtSUUsernameKeyDown");
    pas.Pat_u.frmmain.edtSUConfPassword = pas["Vcl.StdCtrls"].TEdit.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.edtSUConfPassword.FName = "edtSUConfPassword";
    $mod.Place(pas.Pat_u.frmmain.edtSUConfPassword.H,pas.Pat_u.frmmain.tsSignUp.H,'{"x": 162, "y": 340, "w": 371, "h": 29, "maxLength": 25, "textHint": "Confirm Password", "autosize": false, "password": true, "color": 4270879, "fontPx": 19, "fontName": "Arial", "fontColor": 12632256' + ', "bold": true, "underline": false}');
    pas.Pat_u.frmmain.edtSUConfPassword.OnChange = rtl.createCallback(pas.Pat_u.frmmain,"edtSUConfPasswordChange");
    pas.Pat_u.frmmain.edtSUConfPassword.OnKeyDown = rtl.createCallback(pas.Pat_u.frmmain,"edtSUUsernameKeyDown");
    pas.Pat_u.frmmain.edtSUOtbRating = pas["Vcl.StdCtrls"].TEdit.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.edtSUOtbRating.FName = "edtSUOtbRating";
    $mod.Place(pas.Pat_u.frmmain.edtSUOtbRating.H,pas.Pat_u.frmmain.tsSignUp.H,'{"x": 162, "y": 229, "w": 371, "h": 27, "maxLength": 4, "textHint": "Otb Rating", "autosize": false, "numbersOnly": true, "color": 4270879, "fontPx": 19, "fontName": "Arial", "fontColor": 12632256, "b' + 'old": true, "underline": false}');
    pas.Pat_u.frmmain.edtSUOtbRating.OnKeyDown = rtl.createCallback(pas.Pat_u.frmmain,"edtSUUsernameKeyDown");
    pas.Pat_u.frmmain.btnAlreadyHaveAccount = pas["Vcl.StdCtrls"].TButton.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.btnAlreadyHaveAccount.FName = "btnAlreadyHaveAccount";
    $mod.Place(pas.Pat_u.frmmain.btnAlreadyHaveAccount.H,pas.Pat_u.frmmain.tsSignUp.H,'{"x": 405, "y": 90, "w": 75, "h": 25, "text": "Login", "fontPx": 16, "fontName": "Arial", "fontColor": 0, "bold": true, "underline": false}');
    pas.Pat_u.frmmain.btnAlreadyHaveAccount.OnClick = rtl.createCallback(pas.Pat_u.frmmain,"btnAlreadyHaveAccountClick");
    pas.Pat_u.frmmain.btnSUShow1 = pas["Vcl.StdCtrls"].TButton.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.btnSUShow1.FName = "btnSUShow1";
    $mod.Place(pas.Pat_u.frmmain.btnSUShow1.H,pas.Pat_u.frmmain.tsSignUp.H,'{"x": 539, "y": 286, "w": 54, "h": 25, "text": "Show", "fontPx": 16, "fontName": "Arial", "fontColor": 0, "bold": true, "underline": false}');
    pas.Pat_u.frmmain.btnSUShow1.OnClick = rtl.createCallback(pas.Pat_u.frmmain,"btnSUShow1Click");
    pas.Pat_u.frmmain.btnSUShow2 = pas["Vcl.StdCtrls"].TButton.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.btnSUShow2.FName = "btnSUShow2";
    $mod.Place(pas.Pat_u.frmmain.btnSUShow2.H,pas.Pat_u.frmmain.tsSignUp.H,'{"x": 539, "y": 343, "w": 54, "h": 25, "text": "Show", "fontPx": 16, "fontName": "Arial", "fontColor": 0, "bold": true, "underline": false}');
    pas.Pat_u.frmmain.btnSUShow2.OnClick = rtl.createCallback(pas.Pat_u.frmmain,"btnSUShow2Click");
    pas.Pat_u.frmmain.tsUserType = pas["Vcl.ComCtrls"].TTabSheet.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.tsUserType.FName = "tsUserType";
    $mod.Place(pas.Pat_u.frmmain.tsUserType.H,pas.Pat_u.frmmain.pcmain.H,'{"x": 4, "y": 24, "w": 700, "h": 451}');
    pas.Pat_u.frmmain.imgBG3 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.imgBG3.FName = "imgBG3";
    $mod.Place(pas.Pat_u.frmmain.imgBG3.H,pas.Pat_u.frmmain.tsUserType.H,'{"x": 0, "y": 0, "w": 700, "h": 449, "pic": "dfm_frmmain_imgbg3", "stretch": true}');
    pas.Pat_u.frmmain.lblRegister = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.lblRegister.FName = "lblRegister";
    $mod.Place(pas.Pat_u.frmmain.lblRegister.H,pas.Pat_u.frmmain.tsUserType.H,'{"x": 207, "y": 365, "w": 297, "h": 68, "autosize": false, "text": "Register", "fontPx": 48, "fontName": "Arial", "fontColor": 12632256, "bold": true, "underline": false, "center": true, "layout": "tl' + 'Center"}');
    pas.Pat_u.frmmain.lblRegister.OnClick = rtl.createCallback(pas.Pat_u.frmmain,"lblRegisterClick");
    pas.Pat_u.frmmain.imgBack14 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.imgBack14.FName = "imgBack14";
    $mod.Place(pas.Pat_u.frmmain.imgBack14.H,pas.Pat_u.frmmain.tsUserType.H,'{"x": 3, "y": 3, "w": 62, "h": 30, "pic": "dfm_frmmain_imgback14", "stretch": true, "proportional": true}');
    pas.Pat_u.frmmain.imgBack14.OnClick = rtl.createCallback(pas.Pat_u.frmmain,"imgBack14Click");
    pas.Pat_u.frmmain.pnlUserType = pas["Vcl.ExtCtrls"].TPanel.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.pnlUserType.FName = "pnlUserType";
    $mod.Place(pas.Pat_u.frmmain.pnlUserType.H,pas.Pat_u.frmmain.tsUserType.H,'{"x": 270, "y": 178, "w": 25, "h": 120, "color": 4139293, "flat": true}');
    pas.Pat_u.frmmain.rgpUserType = pas["Vcl.ExtCtrls"].TRadioGroup.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.rgpUserType.FName = "rgpUserType";
    $mod.Place(pas.Pat_u.frmmain.rgpUserType.H,pas.Pat_u.frmmain.pnlUserType.H,'{"x": -5, "y": -25, "w": 25, "h": 152, "items": ["", "", ""], "color": 4139549, "fontPx": 12, "fontName": "Segoe UI", "fontColor": 0, "bold": false, "underline": false}');
    pas.Pat_u.frmmain.tsLogin = pas["Vcl.ComCtrls"].TTabSheet.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.tsLogin.FName = "tsLogin";
    $mod.Place(pas.Pat_u.frmmain.tsLogin.H,pas.Pat_u.frmmain.pcmain.H,'{"x": 4, "y": 24, "w": 700, "h": 451}');
    pas.Pat_u.frmmain.imgBG4 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.imgBG4.FName = "imgBG4";
    $mod.Place(pas.Pat_u.frmmain.imgBG4.H,pas.Pat_u.frmmain.tsLogin.H,'{"x": 0, "y": 0, "w": 700, "h": 451, "pic": "dfm_frmmain_imgbg4", "stretch": true}');
    pas.Pat_u.frmmain.lblLI = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.lblLI.FName = "lblLI";
    $mod.Place(pas.Pat_u.frmmain.lblLI.H,pas.Pat_u.frmmain.tsLogin.H,'{"x": 240, "y": 315, "w": 214, "h": 65, "autosize": false, "text": "Login", "fontPx": 43, "fontName": "Segoe UI", "fontColor": 16777215, "bold": false, "underline": false, "center": true}');
    pas.Pat_u.frmmain.lblLI.OnClick = rtl.createCallback(pas.Pat_u.frmmain,"lblLIClick");
    pas.Pat_u.frmmain.imgback2 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.imgback2.FName = "imgback2";
    $mod.Place(pas.Pat_u.frmmain.imgback2.H,pas.Pat_u.frmmain.tsLogin.H,'{"x": 3, "y": 3, "w": 62, "h": 30, "pic": "dfm_frmmain_imgback2", "stretch": true, "proportional": true}');
    pas.Pat_u.frmmain.imgback2.OnClick = rtl.createCallback(pas.Pat_u.frmmain,"imgback2Click");
    pas.Pat_u.frmmain.edtLIUsername = pas["Vcl.StdCtrls"].TEdit.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.edtLIUsername.FName = "edtLIUsername";
    $mod.Place(pas.Pat_u.frmmain.edtLIUsername.H,pas.Pat_u.frmmain.tsLogin.H,'{"x": 182, "y": 163, "w": 339, "h": 33, "maxLength": 20, "textHint": "Username", "autosize": false, "color": 4139807, "fontPx": 19, "fontName": "Segoe UI", "fontColor": 12632256, "bold": true, "underl' + 'ine": false}');
    pas.Pat_u.frmmain.edtLIUsername.OnChange = rtl.createCallback(pas.Pat_u.frmmain,"edtLIUsernameChange");
    pas.Pat_u.frmmain.edtLIUsername.OnKeyDown = rtl.createCallback(pas.Pat_u.frmmain,"edtLIUsernameKeyDown");
    pas.Pat_u.frmmain.edtLIPassword = pas["Vcl.StdCtrls"].TEdit.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.edtLIPassword.FName = "edtLIPassword";
    $mod.Place(pas.Pat_u.frmmain.edtLIPassword.H,pas.Pat_u.frmmain.tsLogin.H,'{"x": 182, "y": 228, "w": 339, "h": 32, "maxLength": 25, "textHint": "Password", "autosize": false, "password": true, "color": 4139807, "fontPx": 19, "fontName": "Segoe UI", "fontColor": 12632256, "bo' + 'ld": true, "underline": false}');
    pas.Pat_u.frmmain.edtLIPassword.OnChange = rtl.createCallback(pas.Pat_u.frmmain,"edtLIPasswordChange");
    pas.Pat_u.frmmain.edtLIPassword.OnKeyDown = rtl.createCallback(pas.Pat_u.frmmain,"edtLIUsernameKeyDown");
    pas.Pat_u.frmmain.btnLINoAccount = pas["Vcl.StdCtrls"].TButton.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.btnLINoAccount.FName = "btnLINoAccount";
    $mod.Place(pas.Pat_u.frmmain.btnLINoAccount.H,pas.Pat_u.frmmain.tsLogin.H,'{"x": 355, "y": 387, "w": 57, "h": 25, "text": "Sign Up", "fontPx": 13, "fontName": "Arial", "fontColor": 0, "bold": true, "underline": false}');
    pas.Pat_u.frmmain.btnLINoAccount.OnClick = rtl.createCallback(pas.Pat_u.frmmain,"btnLINoAccountClick");
    pas.Pat_u.frmmain.btnLIShow = pas["Vcl.StdCtrls"].TButton.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.btnLIShow.FName = "btnLIShow";
    $mod.Place(pas.Pat_u.frmmain.btnLIShow.H,pas.Pat_u.frmmain.tsLogin.H,'{"x": 527, "y": 231, "w": 54, "h": 25, "text": "Show", "fontPx": 17, "fontName": "Arial", "fontColor": 0, "bold": true, "underline": false}');
    pas.Pat_u.frmmain.btnLIShow.OnClick = rtl.createCallback(pas.Pat_u.frmmain,"btnLIShowClick");
    pas.Pat_u.frmmain.tsWelcome = pas["Vcl.ComCtrls"].TTabSheet.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.tsWelcome.FName = "tsWelcome";
    $mod.Place(pas.Pat_u.frmmain.tsWelcome.H,pas.Pat_u.frmmain.pcmain.H,'{"x": 4, "y": 24, "w": 700, "h": 451}');
    pas.Pat_u.frmmain.imgBG5 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.imgBG5.FName = "imgBG5";
    $mod.Place(pas.Pat_u.frmmain.imgBG5.H,pas.Pat_u.frmmain.tsWelcome.H,'{"x": 0, "y": 0, "w": 700, "h": 449, "pic": "dfm_frmmain_imgbg5", "stretch": true}');
    pas.Pat_u.frmmain.lblWCContactUs = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.lblWCContactUs.FName = "lblWCContactUs";
    $mod.Place(pas.Pat_u.frmmain.lblWCContactUs.H,pas.Pat_u.frmmain.tsWelcome.H,'{"x": 587, "y": 10, "w": 101, "h": 22, "text": "Contact Us", "fontPx": 19, "fontName": "Arial", "fontColor": 1624831, "bold": true, "underline": false}');
    pas.Pat_u.frmmain.lblWCContactUs.OnClick = rtl.createCallback(pas.Pat_u.frmmain,"lblWCContactUsClick");
    pas.Pat_u.frmmain.lblWCContactUs.OnMouseLeave = rtl.createCallback(pas.Pat_u.frmmain,"lblWCViewTournamentsMouseLeave");
    pas.Pat_u.frmmain.lblWCContactUs.OnMouseEnter = rtl.createCallback(pas.Pat_u.frmmain,"lblWCViewTournamentsMouseEnter");
    pas.Pat_u.frmmain.lblWCAbout = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.lblWCAbout.FName = "lblWCAbout";
    $mod.Place(pas.Pat_u.frmmain.lblWCAbout.H,pas.Pat_u.frmmain.tsWelcome.H,'{"x": 520, "y": 10, "w": 55, "h": 22, "text": "About", "fontPx": 19, "fontName": "Arial", "fontColor": 1624831, "bold": true, "underline": false}');
    pas.Pat_u.frmmain.lblWCAbout.OnClick = rtl.createCallback(pas.Pat_u.frmmain,"lblWCAboutClick");
    pas.Pat_u.frmmain.lblWCAbout.OnMouseLeave = rtl.createCallback(pas.Pat_u.frmmain,"lblWCViewTournamentsMouseLeave");
    pas.Pat_u.frmmain.lblWCAbout.OnMouseEnter = rtl.createCallback(pas.Pat_u.frmmain,"lblWCViewTournamentsMouseEnter");
    pas.Pat_u.frmmain.lblWCViewTournaments = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.lblWCViewTournaments.FName = "lblWCViewTournaments";
    $mod.Place(pas.Pat_u.frmmain.lblWCViewTournaments.H,pas.Pat_u.frmmain.tsWelcome.H,'{"x": 364, "y": 10, "w": 106, "h": 22, "text": "<UserRole>", "fontPx": 19, "fontName": "Arial", "fontColor": 1624831, "bold": true, "underline": false}');
    pas.Pat_u.frmmain.lblWCViewTournaments.OnClick = rtl.createCallback(pas.Pat_u.frmmain,"lblWCViewTournamentsClick");
    pas.Pat_u.frmmain.lblWCViewTournaments.OnMouseLeave = rtl.createCallback(pas.Pat_u.frmmain,"lblWCViewTournamentsMouseLeave");
    pas.Pat_u.frmmain.lblWCViewTournaments.OnMouseEnter = rtl.createCallback(pas.Pat_u.frmmain,"lblWCViewTournamentsMouseEnter");
    pas.Pat_u.frmmain.lblWCUser = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.lblWCUser.FName = "lblWCUser";
    $mod.Place(pas.Pat_u.frmmain.lblWCUser.H,pas.Pat_u.frmmain.tsWelcome.H,'{"x": 272, "y": 216, "w": 257, "h": 97, "wrap": true, "autosize": false, "text": "", "fontPx": 29, "fontName": "Arial", "fontColor": 1624831, "bold": true, "underline": false, "center": true}');
    pas.Pat_u.frmmain.lblWCMyProfile = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.lblWCMyProfile.FName = "lblWCMyProfile";
    $mod.Place(pas.Pat_u.frmmain.lblWCMyProfile.H,pas.Pat_u.frmmain.tsWelcome.H,'{"x": 27, "y": 10, "w": 93, "h": 22, "text": "My Profile", "fontPx": 19, "fontName": "Arial", "fontColor": 1624831, "bold": true, "underline": false}');
    pas.Pat_u.frmmain.lblWCMyProfile.OnClick = rtl.createCallback(pas.Pat_u.frmmain,"lblWCMyProfileClick");
    pas.Pat_u.frmmain.lblWCMyProfile.OnMouseLeave = rtl.createCallback(pas.Pat_u.frmmain,"lblWCViewTournamentsMouseLeave");
    pas.Pat_u.frmmain.lblWCMyProfile.OnMouseEnter = rtl.createCallback(pas.Pat_u.frmmain,"lblWCViewTournamentsMouseEnter");
    pas.Pat_u.frmmain.tsCreateTournament = pas["Vcl.ComCtrls"].TTabSheet.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.tsCreateTournament.FName = "tsCreateTournament";
    $mod.Place(pas.Pat_u.frmmain.tsCreateTournament.H,pas.Pat_u.frmmain.pcmain.H,'{"x": 4, "y": 24, "w": 700, "h": 451}');
    pas.Pat_u.frmmain.imgBG7 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.imgBG7.FName = "imgBG7";
    $mod.Place(pas.Pat_u.frmmain.imgBG7.H,pas.Pat_u.frmmain.tsCreateTournament.H,'{"x": 0, "y": 0, "w": 700, "h": 450, "pic": "dfm_frmmain_imgbg7", "stretch": true}');
    pas.Pat_u.frmmain.imgctPreviewBG = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.imgctPreviewBG.FName = "imgctPreviewBG";
    $mod.Place(pas.Pat_u.frmmain.imgctPreviewBG.H,pas.Pat_u.frmmain.tsCreateTournament.H,'{"x": 415, "y": 19, "w": 270, "h": 417, "pic": "dfm_frmmain_imgctpreviewbg", "stretch": true, "hint": "Flyer Preview", "showHint": true}');
    pas.Pat_u.frmmain.lblCTpreviewName = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.lblCTpreviewName.FName = "lblCTpreviewName";
    $mod.Place(pas.Pat_u.frmmain.lblCTpreviewName.H,pas.Pat_u.frmmain.tsCreateTournament.H,'{"x": 420, "y": 208, "w": 260, "h": 100, "wrap": true, "autosize": false, "text": "<TourName>", "fontPx": 24, "fontName": "Arial", "fontColor": 12632256, "bold": true, "underline": false, "center": tr' + "ue}");
    pas.Pat_u.frmmain.lblCTpreviewTime = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.lblCTpreviewTime.FName = "lblCTpreviewTime";
    $mod.Place(pas.Pat_u.frmmain.lblCTpreviewTime.H,pas.Pat_u.frmmain.tsCreateTournament.H,'{"x": 415, "y": 290, "w": 270, "h": 100, "autosize": false, "text": "<Time Control>", "fontPx": 19, "fontName": "Arial", "fontColor": 12632256, "bold": false, "underline": false, "center": true}');
    pas.Pat_u.frmmain.lblCTpreviewVariant = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.lblCTpreviewVariant.FName = "lblCTpreviewVariant";
    $mod.Place(pas.Pat_u.frmmain.lblCTpreviewVariant.H,pas.Pat_u.frmmain.tsCreateTournament.H,'{"x": 415, "y": 265, "w": 270, "h": 100, "autosize": false, "text": "<Variant>", "fontPx": 19, "fontName": "Arial", "fontColor": 12632256, "bold": true, "underline": false, "center": true}');
    pas.Pat_u.frmmain.lblCTpreviewlocation = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.lblCTpreviewlocation.FName = "lblCTpreviewlocation";
    $mod.Place(pas.Pat_u.frmmain.lblCTpreviewlocation.H,pas.Pat_u.frmmain.tsCreateTournament.H,'{"x": 416, "y": 314, "w": 269, "h": 100, "autosize": false, "text": "<Location>", "fontPx": 19, "fontName": "Arial", "fontColor": 12632256, "bold": true, "underline": false, "center": true}');
    pas.Pat_u.frmmain.lblCTpreviewdate = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.lblCTpreviewdate.FName = "lblCTpreviewdate";
    $mod.Place(pas.Pat_u.frmmain.lblCTpreviewdate.H,pas.Pat_u.frmmain.tsCreateTournament.H,'{"x": 415, "y": 336, "w": 270, "h": 100, "autosize": false, "text": "<Date>", "fontPx": 21, "fontName": "Arial", "fontColor": 12632256, "bold": false, "underline": false, "center": true}');
    pas.Pat_u.frmmain.imgBack3 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.imgBack3.FName = "imgBack3";
    $mod.Place(pas.Pat_u.frmmain.imgBack3.H,pas.Pat_u.frmmain.tsCreateTournament.H,'{"x": 3, "y": 3, "w": 62, "h": 30, "pic": "dfm_frmmain_imgback3", "stretch": true, "proportional": true}');
    pas.Pat_u.frmmain.imgBack3.OnClick = rtl.createCallback(pas.Pat_u.frmmain,"imgBack3Click");
    pas.Pat_u.frmmain.imgCTBanner = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.imgCTBanner.FName = "imgCTBanner";
    $mod.Place(pas.Pat_u.frmmain.imgCTBanner.H,pas.Pat_u.frmmain.tsCreateTournament.H,'{"x": 418, "y": 19, "w": 265, "h": 164, "pic": "dfm_frmmain_imgctbanner", "stretch": true, "proportional": true, "center": true}');
    pas.Pat_u.frmmain.scrlbxCT = pas["Vcl.Forms"].TScrollBox.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.scrlbxCT.FName = "scrlbxCT";
    $mod.Place(pas.Pat_u.frmmain.scrlbxCT.H,pas.Pat_u.frmmain.tsCreateTournament.H,'{"x": 39, "y": 99, "w": 329, "h": 337, "scrollTop": 271}');
    pas.Pat_u.frmmain.pnlCTScrollBox1 = pas["Vcl.ExtCtrls"].TPanel.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.pnlCTScrollBox1.FName = "pnlCTScrollBox1";
    $mod.Place(pas.Pat_u.frmmain.pnlCTScrollBox1.H,pas.Pat_u.frmmain.scrlbxCT.H,'{"x": -1, "y": -2, "w": 329, "h": 626}');
    pas.Pat_u.frmmain.imgBG6 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.imgBG6.FName = "imgBG6";
    $mod.Place(pas.Pat_u.frmmain.imgBG6.H,pas.Pat_u.frmmain.pnlCTScrollBox1.H,'{"x": 0, "y": 0, "w": 307, "h": 626, "pic": "dfm_frmmain_imgbg6", "stretch": true}');
    pas.Pat_u.frmmain.lblCTCreateTournament = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.lblCTCreateTournament.FName = "lblCTCreateTournament";
    $mod.Place(pas.Pat_u.frmmain.lblCTCreateTournament.H,pas.Pat_u.frmmain.pnlCTScrollBox1.H,'{"x": 22, "y": 561, "w": 269, "h": 55, "autosize": false, "text": "Create Tournament", "fontPx": 27, "fontName": "Arial", "fontColor": 12632256, "bold": true, "underline": false, "center": true, "layo' + 'ut": "tlCenter"}');
    pas.Pat_u.frmmain.lblCTCreateTournament.OnClick = rtl.createCallback(pas.Pat_u.frmmain,"lblCTCreateTournamentClick");
    pas.Pat_u.frmmain.lblctTourPassword = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.lblctTourPassword.FName = "lblctTourPassword";
    $mod.Place(pas.Pat_u.frmmain.lblctTourPassword.H,pas.Pat_u.frmmain.pnlCTScrollBox1.H,'{"x": 22, "y": 1, "w": 165, "h": 30, "visible": false, "text": "lblctTourPassword", "fontPx": 21, "fontName": "Segoe UI", "fontColor": 32896, "bold": false, "underline": false}');
    pas.Pat_u.frmmain.lblctinitialtime = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.lblctinitialtime.FName = "lblctinitialtime";
    $mod.Place(pas.Pat_u.frmmain.lblctinitialtime.H,pas.Pat_u.frmmain.pnlCTScrollBox1.H,'{"x": 1, "y": 37, "w": 76, "h": 15, "visible": false, "text": "lblctinitialtime"}');
    pas.Pat_u.frmmain.lblctIncrement = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.lblctIncrement.FName = "lblctIncrement";
    $mod.Place(pas.Pat_u.frmmain.lblctIncrement.H,pas.Pat_u.frmmain.pnlCTScrollBox1.H,'{"x": 8, "y": 69, "w": 19, "h": 15, "visible": false, "text": "lbl5"}');
    pas.Pat_u.frmmain.edtCTTournamentName = pas["Vcl.StdCtrls"].TEdit.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.edtCTTournamentName.FName = "edtCTTournamentName";
    $mod.Place(pas.Pat_u.frmmain.edtCTTournamentName.H,pas.Pat_u.frmmain.pnlCTScrollBox1.H,'{"x": 23, "y": 69, "w": 265, "h": 37, "maxLength": 30, "textHint": "Tournament Name", "autosize": false, "color": 3877149, "fontPx": 25, "fontName": "Arial", "fontColor": 12632256, "bold": true, "unde' + 'rline": false}');
    pas.Pat_u.frmmain.edtCTTournamentName.OnChange = rtl.createCallback(pas.Pat_u.frmmain,"edtCTTournamentNameChange");
    pas.Pat_u.frmmain.edtCTTournamentName.OnKeyDown = rtl.createCallback(pas.Pat_u.frmmain,"edtCTTournamentNameKeyDown");
    pas.Pat_u.frmmain.edtCTTournamentVariant = pas["Vcl.StdCtrls"].TEdit.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.edtCTTournamentVariant.FName = "edtCTTournamentVariant";
    $mod.Place(pas.Pat_u.frmmain.edtCTTournamentVariant.H,pas.Pat_u.frmmain.pnlCTScrollBox1.H,'{"x": 23, "y": 216, "w": 264, "h": 35, "maxLength": 20, "textHint": "Variant", "autosize": false, "color": 3877149, "fontPx": 25, "fontName": "Arial", "fontColor": 12632256, "bold": true, "underline":' + " false}");
    pas.Pat_u.frmmain.edtCTTournamentVariant.OnChange = rtl.createCallback(pas.Pat_u.frmmain,"edtCTTournamentVariantChange");
    pas.Pat_u.frmmain.edtCTTournamentVariant.OnKeyDown = rtl.createCallback(pas.Pat_u.frmmain,"edtCTTournamentNameKeyDown");
    pas.Pat_u.frmmain.edtCTtournamentLocation = pas["Vcl.StdCtrls"].TEdit.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.edtCTtournamentLocation.FName = "edtCTtournamentLocation";
    $mod.Place(pas.Pat_u.frmmain.edtCTtournamentLocation.H,pas.Pat_u.frmmain.pnlCTScrollBox1.H,'{"x": 24, "y": 292, "w": 264, "h": 37, "maxLength": 25, "textHint": "Location", "autosize": false, "color": 3877149, "fontPx": 25, "fontName": "Arial", "fontColor": 12632256, "bold": true, "underline"' + ": false}");
    pas.Pat_u.frmmain.edtCTtournamentLocation.OnChange = rtl.createCallback(pas.Pat_u.frmmain,"edtCTtournamentLocationChange");
    pas.Pat_u.frmmain.edtCTtournamentLocation.OnKeyDown = rtl.createCallback(pas.Pat_u.frmmain,"edtCTTournamentNameKeyDown");
    pas.Pat_u.frmmain.btnCTAddDescription = pas["Vcl.StdCtrls"].TButton.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.btnCTAddDescription.FName = "btnCTAddDescription";
    $mod.Place(pas.Pat_u.frmmain.btnCTAddDescription.H,pas.Pat_u.frmmain.pnlCTScrollBox1.H,'{"x": 165, "y": 349, "w": 122, "h": 86, "wrap": true, "text": "Add Registration Password", "fontPx": 20, "fontName": "Arial", "fontColor": 0, "bold": true, "underline": false}');
    pas.Pat_u.frmmain.btnCTAddDescription.OnClick = rtl.createCallback(pas.Pat_u.frmmain,"btnCTAddDescriptionClick");
    pas.Pat_u.frmmain.btnCTAddLogo = pas["Vcl.StdCtrls"].TButton.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.btnCTAddLogo.FName = "btnCTAddLogo";
    $mod.Place(pas.Pat_u.frmmain.btnCTAddLogo.H,pas.Pat_u.frmmain.pnlCTScrollBox1.H,'{"x": 28, "y": 462, "w": 257, "h": 28, "text": "Add Logo", "fontPx": 21, "fontName": "Arial", "fontColor": 0, "bold": true, "underline": false}');
    pas.Pat_u.frmmain.btnCTAddLogo.OnClick = rtl.createCallback(pas.Pat_u.frmmain,"btnCTAddLogoClick");
    pas.Pat_u.frmmain.pnlCTScrollbox2 = pas["Vcl.ExtCtrls"].TPanel.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.pnlCTScrollbox2.FName = "pnlCTScrollbox2";
    $mod.Place(pas.Pat_u.frmmain.pnlCTScrollbox2.H,pas.Pat_u.frmmain.pnlCTScrollBox1.H,'{"x": 25, "y": 349, "w": 123, "h": 86, "color": 3811357, "flat": true}');
    pas.Pat_u.frmmain.lblCTMaxPlayers = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.lblCTMaxPlayers.FName = "lblCTMaxPlayers";
    $mod.Place(pas.Pat_u.frmmain.lblCTMaxPlayers.H,pas.Pat_u.frmmain.pnlCTScrollbox2.H,'{"x": 8, "y": 3, "w": 105, "h": 16, "text": "Maximum Players", "fontPx": 13, "fontName": "Arial", "fontColor": 12632256, "bold": false, "underline": false}');
    pas.Pat_u.frmmain.cbxCTMaxPlayers = pas["Vcl.StdCtrls"].TComboBox.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.cbxCTMaxPlayers.FName = "cbxCTMaxPlayers";
    $mod.Place(pas.Pat_u.frmmain.cbxCTMaxPlayers.H,pas.Pat_u.frmmain.pnlCTScrollbox2.H,'{"x": 0, "y": 24, "w": 123, "h": 23, "items": ["4", "8"]}');
    pas.Pat_u.frmmain.cbxCTMaxPlayers.OnKeyDown = rtl.createCallback(pas.Pat_u.frmmain,"edtCTTournamentNameKeyDown");
    pas.Pat_u.frmmain.btnCTTimeControl = pas["Vcl.StdCtrls"].TButton.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.btnCTTimeControl.FName = "btnCTTimeControl";
    $mod.Place(pas.Pat_u.frmmain.btnCTTimeControl.H,pas.Pat_u.frmmain.pnlCTScrollBox1.H,'{"x": 23, "y": 142, "w": 264, "h": 35, "text": "Time Control", "fontPx": 28, "fontName": "Arial Narrow", "fontColor": 0, "bold": true, "underline": false}');
    pas.Pat_u.frmmain.btnCTTimeControl.OnClick = rtl.createCallback(pas.Pat_u.frmmain,"btnCTTimeControlClick");
    pas.Pat_u.frmmain.dtpCTTournamentDate = pas["Vcl.ComCtrls"].TDatePicker.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.dtpCTTournamentDate.FName = "dtpCTTournamentDate";
    $mod.Place(pas.Pat_u.frmmain.dtpCTTournamentDate.H,pas.Pat_u.frmmain.pnlCTScrollBox1.H,'{"x": 28, "y": 511, "w": 256, "h": 32, "fontPx": 27, "fontName": "Arial", "fontColor": 0, "bold": false, "underline": false, "date": 44864.0}');
    pas.Pat_u.frmmain.btnCTChooseTemplate = pas["Vcl.StdCtrls"].TButton.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.btnCTChooseTemplate.FName = "btnCTChooseTemplate";
    $mod.Place(pas.Pat_u.frmmain.btnCTChooseTemplate.H,pas.Pat_u.frmmain.tsCreateTournament.H,'{"x": 48, "y": 60, "w": 308, "h": 24, "text": "Choose Template", "fontPx": 16, "fontName": "Arial", "fontColor": 0, "bold": true, "underline": false}');
    pas.Pat_u.frmmain.btnCTChooseTemplate.OnClick = rtl.createCallback(pas.Pat_u.frmmain,"btnCTChooseTemplateClick");
    pas.Pat_u.frmmain.tsUpcomingTournaments = pas["Vcl.ComCtrls"].TTabSheet.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.tsUpcomingTournaments.FName = "tsUpcomingTournaments";
    $mod.Place(pas.Pat_u.frmmain.tsUpcomingTournaments.H,pas.Pat_u.frmmain.pcmain.H,'{"x": 4, "y": 24, "w": 700, "h": 451}');
    pas.Pat_u.frmmain.imgBG18 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.imgBG18.FName = "imgBG18";
    $mod.Place(pas.Pat_u.frmmain.imgBG18.H,pas.Pat_u.frmmain.tsUpcomingTournaments.H,'{"x": 0, "y": 0, "w": 700, "h": 452, "pic": "dfm_frmmain_imgbg18", "stretch": true}');
    pas.Pat_u.frmmain.imgBack12 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.imgBack12.FName = "imgBack12";
    $mod.Place(pas.Pat_u.frmmain.imgBack12.H,pas.Pat_u.frmmain.tsUpcomingTournaments.H,'{"x": 3, "y": 3, "w": 62, "h": 30, "pic": "dfm_frmmain_imgback12", "stretch": true, "proportional": true}');
    pas.Pat_u.frmmain.imgBack12.OnClick = rtl.createCallback(pas.Pat_u.frmmain,"imgBack12Click");
    pas.Pat_u.frmmain.scrlbxUpcomingTournaments = pas["Vcl.Forms"].TScrollBox.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.scrlbxUpcomingTournaments.FName = "scrlbxUpcomingTournaments";
    $mod.Place(pas.Pat_u.frmmain.scrlbxUpcomingTournaments.H,pas.Pat_u.frmmain.tsUpcomingTournaments.H,'{"x": 100, "y": 125, "w": 505, "h": 283, "flat": true, "scrollTop": 0}');
    pas.Pat_u.frmmain.imgBG20 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.imgBG20.FName = "imgBG20";
    $mod.Place(pas.Pat_u.frmmain.imgBG20.H,pas.Pat_u.frmmain.scrlbxUpcomingTournaments.H,'{"x": 0, "y": 53, "w": 505, "h": 233, "pic": "dfm_frmmain_imgbg20", "stretch": true, "proportional": true}');
    pas.Pat_u.frmmain.lblUTTourName1 = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.lblUTTourName1.FName = "lblUTTourName1";
    $mod.Place(pas.Pat_u.frmmain.lblUTTourName1.H,pas.Pat_u.frmmain.scrlbxUpcomingTournaments.H,'{"x": 118, "y": 59, "w": 139, "h": 57, "wrap": true, "autosize": false, "text": "Boksburg Club Open", "fontPx": 13, "fontName": "Arial", "fontColor": 1624831, "bold": true, "underline": false, "center' + '": true, "layout": "tlCenter"}');
    pas.Pat_u.frmmain.lblUTTourName2 = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.lblUTTourName2.FName = "lblUTTourName2";
    $mod.Place(pas.Pat_u.frmmain.lblUTTourName2.H,pas.Pat_u.frmmain.scrlbxUpcomingTournaments.H,'{"x": 118, "y": 144, "w": 139, "h": 57, "wrap": true, "autosize": false, "text": "Not Boksburg Club Open", "fontPx": 13, "fontName": "Arial", "fontColor": 1624831, "bold": true, "underline": false, "c' + 'enter": true, "layout": "tlCenter"}');
    pas.Pat_u.frmmain.lblUTTourName3 = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.lblUTTourName3.FName = "lblUTTourName3";
    $mod.Place(pas.Pat_u.frmmain.lblUTTourName3.H,pas.Pat_u.frmmain.scrlbxUpcomingTournaments.H,'{"x": 118, "y": 220, "w": 139, "h": 57, "wrap": true, "autosize": false, "text": "Not Boksburg Club Not Open", "fontPx": 13, "fontName": "Arial", "fontColor": 1624831, "bold": true, "underline": false' + ', "center": true, "layout": "tlCenter"}');
    pas.Pat_u.frmmain.lblUTDate1 = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.lblUTDate1.FName = "lblUTDate1";
    $mod.Place(pas.Pat_u.frmmain.lblUTDate1.H,pas.Pat_u.frmmain.scrlbxUpcomingTournaments.H,'{"x": 263, "y": 71, "w": 90, "h": 49, "wrap": true, "autosize": false, "text": "31 November", "fontPx": 15, "fontName": "Arial", "fontColor": 65535, "bold": true, "underline": false, "center": true, "' + 'layout": "tlCenter"}');
    pas.Pat_u.frmmain.lblUTPlayercount1 = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.lblUTPlayercount1.FName = "lblUTPlayercount1";
    $mod.Place(pas.Pat_u.frmmain.lblUTPlayercount1.H,pas.Pat_u.frmmain.scrlbxUpcomingTournaments.H,'{"x": 380, "y": 73, "w": 25, "h": 44, "wrap": true, "autosize": false, "text": "31 32", "fontPx": 21, "fontName": "Arial", "fontColor": 4227327, "bold": false, "underline": false, "center": true}');
    pas.Pat_u.frmmain.lblUTDate2 = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.lblUTDate2.FName = "lblUTDate2";
    $mod.Place(pas.Pat_u.frmmain.lblUTDate2.H,pas.Pat_u.frmmain.scrlbxUpcomingTournaments.H,'{"x": 263, "y": 148, "w": 90, "h": 47, "wrap": true, "autosize": false, "text": "31 November", "fontPx": 15, "fontName": "Arial", "fontColor": 65535, "bold": true, "underline": false, "center": true, ' + '"layout": "tlCenter"}');
    pas.Pat_u.frmmain.lblUTPlayercount2 = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.lblUTPlayercount2.FName = "lblUTPlayercount2";
    $mod.Place(pas.Pat_u.frmmain.lblUTPlayercount2.H,pas.Pat_u.frmmain.scrlbxUpcomingTournaments.H,'{"x": 380, "y": 148, "w": 25, "h": 44, "wrap": true, "autosize": false, "text": "1 32", "fontPx": 21, "fontName": "Arial", "fontColor": 65280, "bold": false, "underline": false, "center": true}');
    pas.Pat_u.frmmain.lblUTDate3 = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.lblUTDate3.FName = "lblUTDate3";
    $mod.Place(pas.Pat_u.frmmain.lblUTDate3.H,pas.Pat_u.frmmain.scrlbxUpcomingTournaments.H,'{"x": 263, "y": 227, "w": 90, "h": 44, "wrap": true, "autosize": false, "text": "31 November", "fontPx": 15, "fontName": "Arial", "fontColor": 65535, "bold": true, "underline": false, "center": true, ' + '"layout": "tlCenter"}');
    pas.Pat_u.frmmain.lblUTPlayerCount3 = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.lblUTPlayerCount3.FName = "lblUTPlayerCount3";
    $mod.Place(pas.Pat_u.frmmain.lblUTPlayerCount3.H,pas.Pat_u.frmmain.scrlbxUpcomingTournaments.H,'{"x": 380, "y": 225, "w": 25, "h": 44, "wrap": true, "autosize": false, "text": "32 32", "fontPx": 21, "fontName": "Arial", "fontColor": 255, "bold": false, "underline": false, "center": true}');
    pas.Pat_u.frmmain.lblUTPlayercountbracket1 = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.lblUTPlayercountbracket1.FName = "lblUTPlayercountbracket1";
    $mod.Place(pas.Pat_u.frmmain.lblUTPlayercountbracket1.H,pas.Pat_u.frmmain.scrlbxUpcomingTournaments.H,'{"x": 378, "y": 77, "w": 28, "h": 20, "text": "____", "fontPx": 16, "fontName": "Arial Narrow", "fontColor": 4227327, "bold": false, "underline": false}');
    pas.Pat_u.frmmain.lblUTPlayercountbracket2 = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.lblUTPlayercountbracket2.FName = "lblUTPlayercountbracket2";
    $mod.Place(pas.Pat_u.frmmain.lblUTPlayercountbracket2.H,pas.Pat_u.frmmain.scrlbxUpcomingTournaments.H,'{"x": 378, "y": 154, "w": 28, "h": 20, "text": "____", "fontPx": 16, "fontName": "Arial Narrow", "fontColor": 65280, "bold": false, "underline": false}');
    pas.Pat_u.frmmain.lblUTPlayercountbracket3 = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.lblUTPlayercountbracket3.FName = "lblUTPlayercountbracket3";
    $mod.Place(pas.Pat_u.frmmain.lblUTPlayercountbracket3.H,pas.Pat_u.frmmain.scrlbxUpcomingTournaments.H,'{"x": 378, "y": 231, "w": 28, "h": 20, "text": "____", "fontPx": 16, "fontName": "Arial Narrow", "fontColor": 255, "bold": false, "underline": false}');
    pas.Pat_u.frmmain.lblUTView1 = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.lblUTView1.FName = "lblUTView1";
    $mod.Place(pas.Pat_u.frmmain.lblUTView1.H,pas.Pat_u.frmmain.scrlbxUpcomingTournaments.H,'{"x": 432, "y": 82, "w": 49, "h": 29, "autosize": false, "text": "View", "fontPx": 21, "fontName": "Arial", "fontColor": 65280, "bold": true, "underline": false, "center": true, "layout": "tlCenter"}');
    pas.Pat_u.frmmain.lblUTView1.OnClick = rtl.createCallback(pas.Pat_u.frmmain,"lblUTView1Click");
    pas.Pat_u.frmmain.lblUTView2 = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.lblUTView2.FName = "lblUTView2";
    $mod.Place(pas.Pat_u.frmmain.lblUTView2.H,pas.Pat_u.frmmain.scrlbxUpcomingTournaments.H,'{"x": 436, "y": 157, "w": 44, "h": 32, "autosize": false, "text": "View", "fontPx": 21, "fontName": "Arial", "fontColor": 65280, "bold": true, "underline": false, "center": true, "layout": "tlCenter"}');
    pas.Pat_u.frmmain.lblUTView2.OnClick = rtl.createCallback(pas.Pat_u.frmmain,"lblUTView2Click");
    pas.Pat_u.frmmain.lblUTView3 = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.lblUTView3.FName = "lblUTView3";
    $mod.Place(pas.Pat_u.frmmain.lblUTView3.H,pas.Pat_u.frmmain.scrlbxUpcomingTournaments.H,'{"x": 436, "y": 234, "w": 44, "h": 26, "autosize": false, "text": "View", "fontPx": 21, "fontName": "Arial", "fontColor": 255, "bold": true, "underline": false, "center": true, "layout": "tlCenter"}');
    pas.Pat_u.frmmain.lblUTView3.OnClick = rtl.createCallback(pas.Pat_u.frmmain,"lblUTView3Click");
    pas.Pat_u.frmmain.imgBG19 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.imgBG19.FName = "imgBG19";
    $mod.Place(pas.Pat_u.frmmain.imgBG19.H,pas.Pat_u.frmmain.scrlbxUpcomingTournaments.H,'{"x": 0, "y": 0, "w": 505, "h": 53, "pic": "dfm_frmmain_imgbg19", "stretch": true, "proportional": true}');
    pas.Pat_u.frmmain.lblUTSort = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.lblUTSort.FName = "lblUTSort";
    $mod.Place(pas.Pat_u.frmmain.lblUTSort.H,pas.Pat_u.frmmain.scrlbxUpcomingTournaments.H,'{"x": 349, "y": 6, "w": 124, "h": 42, "autosize": false, "text": "Sort", "fontPx": 37, "fontName": "Arial", "fontColor": 12632256, "bold": false, "underline": false, "center": true}');
    pas.Pat_u.frmmain.lblUTSort.OnClick = rtl.createCallback(pas.Pat_u.frmmain,"lblUTSortClick");
    pas.Pat_u.frmmain.imgUTBanner1 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.imgUTBanner1.FName = "imgUTBanner1";
    $mod.Place(pas.Pat_u.frmmain.imgUTBanner1.H,pas.Pat_u.frmmain.scrlbxUpcomingTournaments.H,'{"x": 19, "y": 71, "w": 87, "h": 48, "stretch": true, "proportional": true, "center": true}');
    pas.Pat_u.frmmain.imgUTBanner2 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.imgUTBanner2.FName = "imgUTBanner2";
    $mod.Place(pas.Pat_u.frmmain.imgUTBanner2.H,pas.Pat_u.frmmain.scrlbxUpcomingTournaments.H,'{"x": 19, "y": 148, "w": 87, "h": 48, "stretch": true, "proportional": true, "center": true}');
    pas.Pat_u.frmmain.imgUTBanner3 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.imgUTBanner3.FName = "imgUTBanner3";
    $mod.Place(pas.Pat_u.frmmain.imgUTBanner3.H,pas.Pat_u.frmmain.scrlbxUpcomingTournaments.H,'{"x": 19, "y": 223, "w": 87, "h": 48, "stretch": true, "proportional": true, "center": true}');
    pas.Pat_u.frmmain.imgUTNext = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.imgUTNext.FName = "imgUTNext";
    $mod.Place(pas.Pat_u.frmmain.imgUTNext.H,pas.Pat_u.frmmain.scrlbxUpcomingTournaments.H,'{"x": 209, "y": 1, "w": 26, "h": 52}');
    pas.Pat_u.frmmain.imgUTNext.OnClick = rtl.createCallback(pas.Pat_u.frmmain,"imgUTNextClick");
    pas.Pat_u.frmmain.imgUTLast = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.imgUTLast.FName = "imgUTLast";
    $mod.Place(pas.Pat_u.frmmain.imgUTLast.H,pas.Pat_u.frmmain.scrlbxUpcomingTournaments.H,'{"x": 260, "y": 0, "w": 53, "h": 52}');
    pas.Pat_u.frmmain.imgUTLast.OnClick = rtl.createCallback(pas.Pat_u.frmmain,"imgUTLastClick");
    pas.Pat_u.frmmain.imgUTPrior = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.imgUTPrior.FName = "imgUTPrior";
    $mod.Place(pas.Pat_u.frmmain.imgUTPrior.H,pas.Pat_u.frmmain.scrlbxUpcomingTournaments.H,'{"x": 94, "y": 0, "w": 26, "h": 52}');
    pas.Pat_u.frmmain.imgUTPrior.OnClick = rtl.createCallback(pas.Pat_u.frmmain,"imgUTPriorClick");
    pas.Pat_u.frmmain.imgUTFirst = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.imgUTFirst.FName = "imgUTFirst";
    $mod.Place(pas.Pat_u.frmmain.imgUTFirst.H,pas.Pat_u.frmmain.scrlbxUpcomingTournaments.H,'{"x": 19, "y": 0, "w": 53, "h": 52}');
    pas.Pat_u.frmmain.imgUTFirst.OnClick = rtl.createCallback(pas.Pat_u.frmmain,"imgUTFirstClick");
    pas.Pat_u.frmmain.lblUTPassword1 = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.lblUTPassword1.FName = "lblUTPassword1";
    $mod.Place(pas.Pat_u.frmmain.lblUTPassword1.H,pas.Pat_u.frmmain.scrlbxUpcomingTournaments.H,'{"x": 410, "y": 59, "w": 93, "h": 16, "autosize": false, "text": "Password", "fontPx": 13, "fontName": "Arial", "fontColor": 12632256, "bold": false, "underline": false, "center": true}');
    pas.Pat_u.frmmain.lblUTPassword2 = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.lblUTPassword2.FName = "lblUTPassword2";
    $mod.Place(pas.Pat_u.frmmain.lblUTPassword2.H,pas.Pat_u.frmmain.scrlbxUpcomingTournaments.H,'{"x": 410, "y": 135, "w": 93, "h": 16, "autosize": false, "text": "No Password", "fontPx": 13, "fontName": "Arial", "fontColor": 12632256, "bold": false, "underline": false, "center": true}');
    pas.Pat_u.frmmain.lblUTPassword3 = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.lblUTPassword3.FName = "lblUTPassword3";
    $mod.Place(pas.Pat_u.frmmain.lblUTPassword3.H,pas.Pat_u.frmmain.scrlbxUpcomingTournaments.H,'{"x": 410, "y": 212, "w": 93, "h": 16, "autosize": false, "text": "Password", "fontPx": 13, "fontName": "Arial", "fontColor": 12632256, "bold": false, "underline": false, "center": true}');
    pas.Pat_u.frmmain.btnUTSort = pas["Vcl.StdCtrls"].TButton.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.btnUTSort.FName = "btnUTSort";
    $mod.Place(pas.Pat_u.frmmain.btnUTSort.H,pas.Pat_u.frmmain.tsUpcomingTournaments.H,'{"x": 296, "y": 3, "w": 75, "h": 25, "visible": false, "enabled": false, "text": "btnUTSort"}');
    pas.Pat_u.frmmain.btnUTSort.OnClick = rtl.createCallback(pas.Pat_u.frmmain,"btnUTSortClick");
    pas.Pat_u.frmmain.tsTournamentList = pas["Vcl.ComCtrls"].TTabSheet.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.tsTournamentList.FName = "tsTournamentList";
    $mod.Place(pas.Pat_u.frmmain.tsTournamentList.H,pas.Pat_u.frmmain.pcmain.H,'{"x": 4, "y": 24, "w": 700, "h": 451}');
    pas.Pat_u.frmmain.imgBG17 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.imgBG17.FName = "imgBG17";
    $mod.Place(pas.Pat_u.frmmain.imgBG17.H,pas.Pat_u.frmmain.tsTournamentList.H,'{"x": 0, "y": 0, "w": 700, "h": 446, "pic": "dfm_frmmain_imgbg17", "stretch": true}');
    pas.Pat_u.frmmain.imgBack10 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.imgBack10.FName = "imgBack10";
    $mod.Place(pas.Pat_u.frmmain.imgBack10.H,pas.Pat_u.frmmain.tsTournamentList.H,'{"x": 322, "y": 14, "w": 62, "h": 30, "pic": "dfm_frmmain_imgback10", "stretch": true, "proportional": true}');
    pas.Pat_u.frmmain.imgBack10.OnClick = rtl.createCallback(pas.Pat_u.frmmain,"imgBack10Click");
    pas.Pat_u.frmmain.imgVTBG = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.imgVTBG.FName = "imgVTBG";
    $mod.Place(pas.Pat_u.frmmain.imgVTBG.H,pas.Pat_u.frmmain.tsTournamentList.H,'{"x": 400, "y": 16, "w": 291, "h": 417, "pic": "dfm_frmmain_imgvtbg", "stretch": true}');
    pas.Pat_u.frmmain.lblVTDate = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.lblVTDate.FName = "lblVTDate";
    $mod.Place(pas.Pat_u.frmmain.lblVTDate.H,pas.Pat_u.frmmain.tsTournamentList.H,'{"x": 404, "y": 331, "w": 280, "h": 100, "autosize": false, "text": "<Date>", "fontPx": 21, "fontName": "Arial", "fontColor": 12632256, "bold": true, "underline": false, "center": true}');
    pas.Pat_u.frmmain.lblVTLocation = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.lblVTLocation.FName = "lblVTLocation";
    $mod.Place(pas.Pat_u.frmmain.lblVTLocation.H,pas.Pat_u.frmmain.tsTournamentList.H,'{"x": 404, "y": 307, "w": 280, "h": 100, "autosize": false, "text": "<Location>", "fontPx": 19, "fontName": "Arial", "fontColor": 12632256, "bold": true, "underline": false, "center": true}');
    pas.Pat_u.frmmain.lblVTName = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.lblVTName.FName = "lblVTName";
    $mod.Place(pas.Pat_u.frmmain.lblVTName.H,pas.Pat_u.frmmain.tsTournamentList.H,'{"x": 404, "y": 200, "w": 280, "h": 100, "wrap": true, "autosize": false, "text": "<TourName>", "fontPx": 24, "fontName": "Arial", "fontColor": 12632256, "bold": true, "underline": false, "center": tr' + "ue}");
    pas.Pat_u.frmmain.lblVTTimeControl = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.lblVTTimeControl.FName = "lblVTTimeControl";
    $mod.Place(pas.Pat_u.frmmain.lblVTTimeControl.H,pas.Pat_u.frmmain.tsTournamentList.H,'{"x": 404, "y": 282, "w": 280, "h": 100, "autosize": false, "text": "<Time Control>", "fontPx": 19, "fontName": "Arial", "fontColor": 12632256, "bold": false, "underline": false, "center": true}');
    pas.Pat_u.frmmain.lblVTVariant = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.lblVTVariant.FName = "lblVTVariant";
    $mod.Place(pas.Pat_u.frmmain.lblVTVariant.H,pas.Pat_u.frmmain.tsTournamentList.H,'{"x": 404, "y": 258, "w": 280, "h": 100, "autosize": false, "text": "<Variant>", "fontPx": 19, "fontName": "Arial", "fontColor": 12632256, "bold": true, "underline": false, "center": true}');
    pas.Pat_u.frmmain.imgVTBanner = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.imgVTBanner.FName = "imgVTBanner";
    $mod.Place(pas.Pat_u.frmmain.imgVTBanner.H,pas.Pat_u.frmmain.tsTournamentList.H,'{"x": 403, "y": 16, "w": 288, "h": 163, "stretch": true, "proportional": true, "center": true}');
    pas.Pat_u.frmmain.lblVTNumber1 = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.lblVTNumber1.FName = "lblVTNumber1";
    $mod.Place(pas.Pat_u.frmmain.lblVTNumber1.H,pas.Pat_u.frmmain.tsTournamentList.H,'{"x": 9, "y": 51, "w": 24, "h": 42, "autosize": false, "text": "1", "fontPx": 24, "fontName": "Arial", "fontColor": 12632256, "bold": true, "underline": false, "center": true, "layout": "tlCenter"}');
    pas.Pat_u.frmmain.lblVTNumber2 = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.lblVTNumber2.FName = "lblVTNumber2";
    $mod.Place(pas.Pat_u.frmmain.lblVTNumber2.H,pas.Pat_u.frmmain.tsTournamentList.H,'{"x": 9, "y": 103, "w": 24, "h": 42, "autosize": false, "text": "2", "fontPx": 24, "fontName": "Arial", "fontColor": 12632256, "bold": true, "underline": false, "center": true, "layout": "tlCenter"}');
    pas.Pat_u.frmmain.lblVTNumber4 = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.lblVTNumber4.FName = "lblVTNumber4";
    $mod.Place(pas.Pat_u.frmmain.lblVTNumber4.H,pas.Pat_u.frmmain.tsTournamentList.H,'{"x": 9, "y": 200, "w": 24, "h": 42, "autosize": false, "text": "4", "fontPx": 24, "fontName": "Arial", "fontColor": 12632256, "bold": true, "underline": false, "center": true, "layout": "tlCenter"}');
    pas.Pat_u.frmmain.lblVTNumber3 = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.lblVTNumber3.FName = "lblVTNumber3";
    $mod.Place(pas.Pat_u.frmmain.lblVTNumber3.H,pas.Pat_u.frmmain.tsTournamentList.H,'{"x": 9, "y": 152, "w": 24, "h": 42, "autosize": false, "text": "3", "fontPx": 24, "fontName": "Arial", "fontColor": 12632256, "bold": true, "underline": false, "center": true, "layout": "tlCenter"}');
    pas.Pat_u.frmmain.lblVTNumber6 = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.lblVTNumber6.FName = "lblVTNumber6";
    $mod.Place(pas.Pat_u.frmmain.lblVTNumber6.H,pas.Pat_u.frmmain.tsTournamentList.H,'{"x": 9, "y": 295, "w": 24, "h": 42, "autosize": false, "text": "6", "fontPx": 24, "fontName": "Arial", "fontColor": 12632256, "bold": true, "underline": false, "center": true, "layout": "tlCenter"}');
    pas.Pat_u.frmmain.lblVTNumber5 = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.lblVTNumber5.FName = "lblVTNumber5";
    $mod.Place(pas.Pat_u.frmmain.lblVTNumber5.H,pas.Pat_u.frmmain.tsTournamentList.H,'{"x": 9, "y": 247, "w": 24, "h": 42, "autosize": false, "text": "5", "fontPx": 24, "fontName": "Arial", "fontColor": 12632256, "bold": true, "underline": false, "center": true, "layout": "tlCenter"}');
    pas.Pat_u.frmmain.lblVTNumber8 = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.lblVTNumber8.FName = "lblVTNumber8";
    $mod.Place(pas.Pat_u.frmmain.lblVTNumber8.H,pas.Pat_u.frmmain.tsTournamentList.H,'{"x": 9, "y": 387, "w": 24, "h": 42, "autosize": false, "text": "8", "fontPx": 24, "fontName": "Arial", "fontColor": 12632256, "bold": true, "underline": false, "center": true, "layout": "tlCenter"}');
    pas.Pat_u.frmmain.lblVTNumber7 = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.lblVTNumber7.FName = "lblVTNumber7";
    $mod.Place(pas.Pat_u.frmmain.lblVTNumber7.H,pas.Pat_u.frmmain.tsTournamentList.H,'{"x": 9, "y": 339, "w": 24, "h": 42, "autosize": false, "text": "7", "fontPx": 24, "fontName": "Arial", "fontColor": 12632256, "bold": true, "underline": false, "center": true, "layout": "tlCenter"}');
    pas.Pat_u.frmmain.lblVTRating1 = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.lblVTRating1.FName = "lblVTRating1";
    $mod.Place(pas.Pat_u.frmmain.lblVTRating1.H,pas.Pat_u.frmmain.tsTournamentList.H,'{"x": 247, "y": 51, "w": 50, "h": 51, "autosize": false, "text": "2355", "fontPx": 19, "fontName": "Arial", "fontColor": 65535, "bold": false, "underline": false, "center": true, "layout": "tlCenter"}');
    pas.Pat_u.frmmain.lblVTRating2 = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.lblVTRating2.FName = "lblVTRating2";
    $mod.Place(pas.Pat_u.frmmain.lblVTRating2.H,pas.Pat_u.frmmain.tsTournamentList.H,'{"x": 247, "y": 99, "w": 50, "h": 51, "autosize": false, "text": "2355", "fontPx": 19, "fontName": "Arial", "fontColor": 65535, "bold": false, "underline": false, "center": true, "layout": "tlCenter"}');
    pas.Pat_u.frmmain.lblVTRating3 = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.lblVTRating3.FName = "lblVTRating3";
    $mod.Place(pas.Pat_u.frmmain.lblVTRating3.H,pas.Pat_u.frmmain.tsTournamentList.H,'{"x": 247, "y": 146, "w": 50, "h": 51, "autosize": false, "text": "2355", "fontPx": 19, "fontName": "Arial", "fontColor": 65535, "bold": false, "underline": false, "center": true, "layout": "tlCenter"' + "}");
    pas.Pat_u.frmmain.lblVTRating4 = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.lblVTRating4.FName = "lblVTRating4";
    $mod.Place(pas.Pat_u.frmmain.lblVTRating4.H,pas.Pat_u.frmmain.tsTournamentList.H,'{"x": 247, "y": 194, "w": 50, "h": 51, "autosize": false, "text": "2355", "fontPx": 19, "fontName": "Arial", "fontColor": 65535, "bold": false, "underline": false, "center": true, "layout": "tlCenter"' + "}");
    pas.Pat_u.frmmain.lblVTRating5 = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.lblVTRating5.FName = "lblVTRating5";
    $mod.Place(pas.Pat_u.frmmain.lblVTRating5.H,pas.Pat_u.frmmain.tsTournamentList.H,'{"x": 247, "y": 241, "w": 50, "h": 51, "autosize": false, "text": "2355", "fontPx": 19, "fontName": "Arial", "fontColor": 65535, "bold": false, "underline": false, "center": true, "layout": "tlCenter"' + "}");
    pas.Pat_u.frmmain.lblVTRating6 = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.lblVTRating6.FName = "lblVTRating6";
    $mod.Place(pas.Pat_u.frmmain.lblVTRating6.H,pas.Pat_u.frmmain.tsTournamentList.H,'{"x": 247, "y": 288, "w": 50, "h": 51, "autosize": false, "text": "2355", "fontPx": 19, "fontName": "Arial", "fontColor": 65535, "bold": false, "underline": false, "center": true, "layout": "tlCenter"' + "}");
    pas.Pat_u.frmmain.lblVTRating7 = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.lblVTRating7.FName = "lblVTRating7";
    $mod.Place(pas.Pat_u.frmmain.lblVTRating7.H,pas.Pat_u.frmmain.tsTournamentList.H,'{"x": 247, "y": 334, "w": 50, "h": 51, "autosize": false, "text": "2355", "fontPx": 19, "fontName": "Arial", "fontColor": 65535, "bold": false, "underline": false, "center": true, "layout": "tlCenter"' + "}");
    pas.Pat_u.frmmain.lblVTRating8 = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.lblVTRating8.FName = "lblVTRating8";
    $mod.Place(pas.Pat_u.frmmain.lblVTRating8.H,pas.Pat_u.frmmain.tsTournamentList.H,'{"x": 247, "y": 380, "w": 50, "h": 51, "autosize": false, "text": "2355", "fontPx": 19, "fontName": "Arial", "fontColor": 65535, "bold": false, "underline": false, "center": true, "layout": "tlCenter"' + "}");
    pas.Pat_u.frmmain.lblVTPlayers = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.lblVTPlayers.FName = "lblVTPlayers";
    $mod.Place(pas.Pat_u.frmmain.lblVTPlayers.H,pas.Pat_u.frmmain.tsTournamentList.H,'{"x": 88, "y": 15, "w": 96, "h": 30, "text": "Players:", "fontPx": 25, "fontName": "Arial", "fontColor": 12632256, "bold": true, "underline": false}');
    pas.Pat_u.frmmain.btnVTPlayersList = pas["Vcl.StdCtrls"].TButton.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.btnVTPlayersList.FName = "btnVTPlayersList";
    $mod.Place(pas.Pat_u.frmmain.btnVTPlayersList.H,pas.Pat_u.frmmain.tsTournamentList.H,'{"x": 238, "y": 18, "w": 62, "h": 26, "text": "Edit", "fontPx": 19, "fontName": "Arial Narrow", "fontColor": 0, "bold": true, "underline": false}');
    pas.Pat_u.frmmain.btnVTPlayersList.OnClick = rtl.createCallback(pas.Pat_u.frmmain,"btnVTPlayersListClick");
    pas.Pat_u.frmmain.edtVTPlayer1 = pas["Vcl.StdCtrls"].TEdit.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.edtVTPlayer1.FName = "edtVTPlayer1";
    $mod.Place(pas.Pat_u.frmmain.edtVTPlayer1.H,pas.Pat_u.frmmain.tsTournamentList.H,'{"x": 41, "y": 51, "w": 200, "h": 51, "autosize": false, "readonly": true, "textValue": "  Player", "color": 6699804, "fontPx": 36, "fontName": "Arial", "fontColor": 16777215, "bold": false, "underlin' + 'e": false}');
    pas.Pat_u.frmmain.edtVTPlayer2 = pas["Vcl.StdCtrls"].TEdit.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.edtVTPlayer2.FName = "edtVTPlayer2";
    $mod.Place(pas.Pat_u.frmmain.edtVTPlayer2.H,pas.Pat_u.frmmain.tsTournamentList.H,'{"x": 41, "y": 98, "w": 200, "h": 49, "autosize": false, "readonly": true, "textValue": "  Player", "color": 4794384, "fontPx": 36, "fontName": "Arial", "fontColor": 16777215, "bold": false, "underlin' + 'e": false}');
    pas.Pat_u.frmmain.edtVTPlayer4 = pas["Vcl.StdCtrls"].TEdit.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.edtVTPlayer4.FName = "edtVTPlayer4";
    $mod.Place(pas.Pat_u.frmmain.edtVTPlayer4.H,pas.Pat_u.frmmain.tsTournamentList.H,'{"x": 41, "y": 192, "w": 200, "h": 49, "autosize": false, "readonly": true, "textValue": "  Player", "color": 4794384, "fontPx": 36, "fontName": "Arial", "fontColor": 16777215, "bold": false, "underli' + 'ne": false}');
    pas.Pat_u.frmmain.edtVTPlayer3 = pas["Vcl.StdCtrls"].TEdit.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.edtVTPlayer3.FName = "edtVTPlayer3";
    $mod.Place(pas.Pat_u.frmmain.edtVTPlayer3.H,pas.Pat_u.frmmain.tsTournamentList.H,'{"x": 41, "y": 145, "w": 200, "h": 49, "autosize": false, "readonly": true, "textValue": "  Player", "color": 6699804, "fontPx": 36, "fontName": "Arial", "fontColor": 16777215, "bold": false, "underli' + 'ne": false}');
    pas.Pat_u.frmmain.edtVTPlayer6 = pas["Vcl.StdCtrls"].TEdit.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.edtVTPlayer6.FName = "edtVTPlayer6";
    $mod.Place(pas.Pat_u.frmmain.edtVTPlayer6.H,pas.Pat_u.frmmain.tsTournamentList.H,'{"x": 41, "y": 285, "w": 200, "h": 49, "autosize": false, "readonly": true, "textValue": "  Player", "color": 4794384, "fontPx": 36, "fontName": "Arial", "fontColor": 16777215, "bold": false, "underli' + 'ne": false}');
    pas.Pat_u.frmmain.edtVTPlayer5 = pas["Vcl.StdCtrls"].TEdit.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.edtVTPlayer5.FName = "edtVTPlayer5";
    $mod.Place(pas.Pat_u.frmmain.edtVTPlayer5.H,pas.Pat_u.frmmain.tsTournamentList.H,'{"x": 41, "y": 238, "w": 200, "h": 49, "autosize": false, "readonly": true, "textValue": "  Player", "color": 6699804, "fontPx": 36, "fontName": "Arial", "fontColor": 16777215, "bold": false, "underli' + 'ne": false}');
    pas.Pat_u.frmmain.edtVTPlayer8 = pas["Vcl.StdCtrls"].TEdit.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.edtVTPlayer8.FName = "edtVTPlayer8";
    $mod.Place(pas.Pat_u.frmmain.edtVTPlayer8.H,pas.Pat_u.frmmain.tsTournamentList.H,'{"x": 41, "y": 378, "w": 200, "h": 49, "autosize": false, "readonly": true, "textValue": "  Player", "color": 4794384, "fontPx": 36, "fontName": "Arial", "fontColor": 16777215, "bold": false, "underli' + 'ne": false}');
    pas.Pat_u.frmmain.edtVTPlayer7 = pas["Vcl.StdCtrls"].TEdit.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.edtVTPlayer7.FName = "edtVTPlayer7";
    $mod.Place(pas.Pat_u.frmmain.edtVTPlayer7.H,pas.Pat_u.frmmain.tsTournamentList.H,'{"x": 41, "y": 331, "w": 200, "h": 49, "autosize": false, "readonly": true, "textValue": "  Player", "color": 6699804, "fontPx": 36, "fontName": "Arial", "fontColor": 16777215, "bold": false, "underli' + 'ne": false}');
    pas.Pat_u.frmmain.tsDatabasesPage = pas["Vcl.ComCtrls"].TTabSheet.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.tsDatabasesPage.FName = "tsDatabasesPage";
    $mod.Place(pas.Pat_u.frmmain.tsDatabasesPage.H,pas.Pat_u.frmmain.pcmain.H,'{"x": 4, "y": 24, "w": 700, "h": 451}');
    pas.Pat_u.frmmain.imgBG8 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.imgBG8.FName = "imgBG8";
    $mod.Place(pas.Pat_u.frmmain.imgBG8.H,pas.Pat_u.frmmain.tsDatabasesPage.H,'{"x": 0, "y": 0, "w": 698, "h": 449, "pic": "dfm_frmmain_imgbg8", "stretch": true}');
    pas.Pat_u.frmmain.imgDBRoleRequests = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.imgDBRoleRequests.FName = "imgDBRoleRequests";
    $mod.Place(pas.Pat_u.frmmain.imgDBRoleRequests.H,pas.Pat_u.frmmain.tsDatabasesPage.H,'{"x": 154, "y": 328, "w": 381, "h": 59}');
    pas.Pat_u.frmmain.imgDBRoleRequests.OnClick = rtl.createCallback(pas.Pat_u.frmmain,"imgDBRoleRequestsClick");
    pas.Pat_u.frmmain.imgDBViewTournaments = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.imgDBViewTournaments.FName = "imgDBViewTournaments";
    $mod.Place(pas.Pat_u.frmmain.imgDBViewTournaments.H,pas.Pat_u.frmmain.tsDatabasesPage.H,'{"x": 154, "y": 250, "w": 381, "h": 59}');
    pas.Pat_u.frmmain.imgDBViewTournaments.OnClick = rtl.createCallback(pas.Pat_u.frmmain,"imgDBViewTournamentsClick");
    pas.Pat_u.frmmain.imgDBViewPlayerbase = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.imgDBViewPlayerbase.FName = "imgDBViewPlayerbase";
    $mod.Place(pas.Pat_u.frmmain.imgDBViewPlayerbase.H,pas.Pat_u.frmmain.tsDatabasesPage.H,'{"x": 155, "y": 171, "w": 381, "h": 59}');
    pas.Pat_u.frmmain.imgDBViewPlayerbase.OnClick = rtl.createCallback(pas.Pat_u.frmmain,"imgDBViewPlayerbaseClick");
    pas.Pat_u.frmmain.imgBack4 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.imgBack4.FName = "imgBack4";
    $mod.Place(pas.Pat_u.frmmain.imgBack4.H,pas.Pat_u.frmmain.tsDatabasesPage.H,'{"x": 3, "y": 3, "w": 62, "h": 30, "pic": "dfm_frmmain_imgback4", "stretch": true, "proportional": true}');
    pas.Pat_u.frmmain.imgBack4.OnClick = rtl.createCallback(pas.Pat_u.frmmain,"imgBack4Click");
    pas.Pat_u.frmmain.tsRoleRequests = pas["Vcl.ComCtrls"].TTabSheet.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.tsRoleRequests.FName = "tsRoleRequests";
    $mod.Place(pas.Pat_u.frmmain.tsRoleRequests.H,pas.Pat_u.frmmain.pcmain.H,'{"x": 4, "y": 24, "w": 700, "h": 451}');
    pas.Pat_u.frmmain.imgBG9 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.imgBG9.FName = "imgBG9";
    $mod.Place(pas.Pat_u.frmmain.imgBG9.H,pas.Pat_u.frmmain.tsRoleRequests.H,'{"x": 0, "y": 0, "w": 697, "h": 450, "pic": "dfm_frmmain_imgbg9", "stretch": true}');
    pas.Pat_u.frmmain.lblRPRequestedRole = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.lblRPRequestedRole.FName = "lblRPRequestedRole";
    $mod.Place(pas.Pat_u.frmmain.lblRPRequestedRole.H,pas.Pat_u.frmmain.tsRoleRequests.H,'{"x": 146, "y": 72, "w": 551, "h": 29, "autosize": false, "text": "Requested Role: ", "fontPx": 24, "fontName": "Arial", "fontColor": 65535, "bold": true, "underline": false}');
    pas.Pat_u.frmmain.lblRPUsername = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.lblRPUsername.FName = "lblRPUsername";
    $mod.Place(pas.Pat_u.frmmain.lblRPUsername.H,pas.Pat_u.frmmain.tsRoleRequests.H,'{"x": 211, "y": 107, "w": 486, "h": 29, "autosize": false, "text": "Username:", "fontPx": 24, "fontName": "Arial", "fontColor": 65535, "bold": true, "underline": false}');
    pas.Pat_u.frmmain.lblRPNameSurname = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.lblRPNameSurname.FName = "lblRPNameSurname";
    $mod.Place(pas.Pat_u.frmmain.lblRPNameSurname.H,pas.Pat_u.frmmain.tsRoleRequests.H,'{"x": 102, "y": 142, "w": 595, "h": 29, "autosize": false, "text": "Name and Surname:", "fontPx": 24, "fontName": "Arial", "fontColor": 65535, "bold": true, "underline": false}');
    pas.Pat_u.frmmain.lblRPRating = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.lblRPRating.FName = "lblRPRating";
    $mod.Place(pas.Pat_u.frmmain.lblRPRating.H,pas.Pat_u.frmmain.tsRoleRequests.H,'{"x": 250, "y": 177, "w": 423, "h": 29, "autosize": false, "text": "Rating:", "fontPx": 24, "fontName": "Arial", "fontColor": 65535, "bold": true, "underline": false}');
    pas.Pat_u.frmmain.imgBack9 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.imgBack9.FName = "imgBack9";
    $mod.Place(pas.Pat_u.frmmain.imgBack9.H,pas.Pat_u.frmmain.tsRoleRequests.H,'{"x": 3, "y": 3, "w": 62, "h": 30, "pic": "dfm_frmmain_imgback9", "stretch": true, "proportional": true}');
    pas.Pat_u.frmmain.imgBack9.OnClick = rtl.createCallback(pas.Pat_u.frmmain,"imgBack9Click");
    pas.Pat_u.frmmain.btnRPAccept = pas["Vcl.Buttons"].TBitBtn.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.btnRPAccept.FName = "btnRPAccept";
    $mod.Place(pas.Pat_u.frmmain.btnRPAccept.H,pas.Pat_u.frmmain.tsRoleRequests.H,'{"x": 208, "y": 320, "w": 129, "h": 41, "glyph": "dfm_frmmain_btnrpaccept", "text": "Accept", "fontPx": 24, "fontName": "Arial", "fontColor": 0, "bold": true, "underline": false}');
    pas.Pat_u.frmmain.btnRPAccept.OnClick = rtl.createCallback(pas.Pat_u.frmmain,"btnRPAcceptClick");
    pas.Pat_u.frmmain.btnRPDeny = pas["Vcl.Buttons"].TBitBtn.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.btnRPDeny.FName = "btnRPDeny";
    $mod.Place(pas.Pat_u.frmmain.btnRPDeny.H,pas.Pat_u.frmmain.tsRoleRequests.H,'{"x": 360, "y": 320, "w": 113, "h": 41, "glyph": "dfm_frmmain_btnrpdeny", "text": "Deny", "fontPx": 24, "fontName": "Arial", "fontColor": 0, "bold": true, "underline": false}');
    pas.Pat_u.frmmain.btnRPDeny.OnClick = rtl.createCallback(pas.Pat_u.frmmain,"btnRPDenyClick");
    pas.Pat_u.frmmain.tsOrganiserOptions = pas["Vcl.ComCtrls"].TTabSheet.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.tsOrganiserOptions.FName = "tsOrganiserOptions";
    $mod.Place(pas.Pat_u.frmmain.tsOrganiserOptions.H,pas.Pat_u.frmmain.pcmain.H,'{"x": 4, "y": 24, "w": 700, "h": 451}');
    pas.Pat_u.frmmain.imgBG11 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.imgBG11.FName = "imgBG11";
    $mod.Place(pas.Pat_u.frmmain.imgBG11.H,pas.Pat_u.frmmain.tsOrganiserOptions.H,'{"x": 0, "y": 0, "w": 697, "h": 449, "pic": "dfm_frmmain_imgbg11", "stretch": true}');
    pas.Pat_u.frmmain.imgBack5 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.imgBack5.FName = "imgBack5";
    $mod.Place(pas.Pat_u.frmmain.imgBack5.H,pas.Pat_u.frmmain.tsOrganiserOptions.H,'{"x": 3, "y": 3, "w": 62, "h": 30, "pic": "dfm_frmmain_imgback5", "stretch": true, "proportional": true}');
    pas.Pat_u.frmmain.imgBack5.OnClick = rtl.createCallback(pas.Pat_u.frmmain,"imgBack5Click");
    pas.Pat_u.frmmain.lblCT = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.lblCT.FName = "lblCT";
    $mod.Place(pas.Pat_u.frmmain.lblCT.H,pas.Pat_u.frmmain.tsOrganiserOptions.H,'{"x": 80, "y": 98, "w": 546, "h": 51, "autosize": false, "text": ""}');
    pas.Pat_u.frmmain.lblCT.OnClick = rtl.createCallback(pas.Pat_u.frmmain,"lblCTClick");
    pas.Pat_u.frmmain.lblViewCT = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.lblViewCT.FName = "lblViewCT";
    $mod.Place(pas.Pat_u.frmmain.lblViewCT.H,pas.Pat_u.frmmain.tsOrganiserOptions.H,'{"x": 81, "y": 192, "w": 546, "h": 51, "autosize": false, "text": ""}');
    pas.Pat_u.frmmain.lblViewCT.OnClick = rtl.createCallback(pas.Pat_u.frmmain,"lblViewCTClick");
    pas.Pat_u.frmmain.lblViewPT = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.lblViewPT.FName = "lblViewPT";
    $mod.Place(pas.Pat_u.frmmain.lblViewPT.H,pas.Pat_u.frmmain.tsOrganiserOptions.H,'{"x": 81, "y": 285, "w": 546, "h": 51, "autosize": false, "text": ""}');
    pas.Pat_u.frmmain.lblViewPT.OnClick = rtl.createCallback(pas.Pat_u.frmmain,"lblViewPTClick");
    pas.Pat_u.frmmain.tsPlayerbase = pas["Vcl.ComCtrls"].TTabSheet.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.tsPlayerbase.FName = "tsPlayerbase";
    $mod.Place(pas.Pat_u.frmmain.tsPlayerbase.H,pas.Pat_u.frmmain.pcmain.H,'{"x": 4, "y": 24, "w": 700, "h": 451}');
    pas.Pat_u.frmmain.imgBG10 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.imgBG10.FName = "imgBG10";
    $mod.Place(pas.Pat_u.frmmain.imgBG10.H,pas.Pat_u.frmmain.tsPlayerbase.H,'{"x": 0, "y": 0, "w": 697, "h": 449, "pic": "dfm_frmmain_imgbg10", "stretch": true}');
    pas.Pat_u.frmmain.imgBack6 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.imgBack6.FName = "imgBack6";
    $mod.Place(pas.Pat_u.frmmain.imgBack6.H,pas.Pat_u.frmmain.tsPlayerbase.H,'{"x": 3, "y": 3, "w": 62, "h": 30, "pic": "dfm_frmmain_imgback6", "stretch": true, "proportional": true}');
    pas.Pat_u.frmmain.dbgrd1 = pas["Vcl.DBGrids"].TDBGrid.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.dbgrd1.FName = "dbgrd1";
    $mod.Place(pas.Pat_u.frmmain.dbgrd1.H,pas.Pat_u.frmmain.tsPlayerbase.H,'{"x": 27, "y": 56, "w": 646, "h": 313, "fontPx": 13, "fontName": "Arial", "fontColor": 0, "bold": false, "underline": false}');
    pas.Pat_u.frmmain.btnPBFirst = pas["Vcl.StdCtrls"].TButton.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.btnPBFirst.FName = "btnPBFirst";
    $mod.Place(pas.Pat_u.frmmain.btnPBFirst.H,pas.Pat_u.frmmain.tsPlayerbase.H,'{"x": 237, "y": 388, "w": 45, "h": 45, "text": "|<", "fontPx": 48, "fontName": "Arial", "fontColor": 0, "bold": true, "underline": false}');
    pas.Pat_u.frmmain.btnPBFirst.OnClick = rtl.createCallback(pas.Pat_u.frmmain,"btnPBFirstClick");
    pas.Pat_u.frmmain.btnPBLast = pas["Vcl.StdCtrls"].TButton.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.btnPBLast.FName = "btnPBLast";
    $mod.Place(pas.Pat_u.frmmain.btnPBLast.H,pas.Pat_u.frmmain.tsPlayerbase.H,'{"x": 390, "y": 388, "w": 45, "h": 45, "text": ">|", "fontPx": 48, "fontName": "Arial", "fontColor": 0, "bold": true, "underline": false}');
    pas.Pat_u.frmmain.btnPBLast.OnClick = rtl.createCallback(pas.Pat_u.frmmain,"btnPBLastClick");
    pas.Pat_u.frmmain.btnPBPrior = pas["Vcl.StdCtrls"].TButton.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.btnPBPrior.FName = "btnPBPrior";
    $mod.Place(pas.Pat_u.frmmain.btnPBPrior.H,pas.Pat_u.frmmain.tsPlayerbase.H,'{"x": 288, "y": 388, "w": 45, "h": 45, "text": "<", "fontPx": 48, "fontName": "Arial", "fontColor": 0, "bold": true, "underline": false}');
    pas.Pat_u.frmmain.btnPBPrior.OnClick = rtl.createCallback(pas.Pat_u.frmmain,"btnPBPriorClick");
    pas.Pat_u.frmmain.btnPBNext = pas["Vcl.StdCtrls"].TButton.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.btnPBNext.FName = "btnPBNext";
    $mod.Place(pas.Pat_u.frmmain.btnPBNext.H,pas.Pat_u.frmmain.tsPlayerbase.H,'{"x": 339, "y": 388, "w": 45, "h": 45, "text": ">", "fontPx": 48, "fontName": "Arial", "fontColor": 0, "bold": true, "underline": false}');
    pas.Pat_u.frmmain.tsResults8 = pas["Vcl.ComCtrls"].TTabSheet.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.tsResults8.FName = "tsResults8";
    $mod.Place(pas.Pat_u.frmmain.tsResults8.H,pas.Pat_u.frmmain.pcmain.H,'{"x": 4, "y": 24, "w": 700, "h": 451}');
    pas.Pat_u.frmmain.imgBG13 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.imgBG13.FName = "imgBG13";
    $mod.Place(pas.Pat_u.frmmain.imgBG13.H,pas.Pat_u.frmmain.tsResults8.H,'{"x": 0, "y": 0, "w": 697, "h": 446, "pic": "dfm_frmmain_imgbg13", "stretch": true}');
    pas.Pat_u.frmmain.imgBack8 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.imgBack8.FName = "imgBack8";
    $mod.Place(pas.Pat_u.frmmain.imgBack8.H,pas.Pat_u.frmmain.tsResults8.H,'{"x": 3, "y": 3, "w": 62, "h": 30, "pic": "dfm_frmmain_imgback8", "stretch": true, "proportional": true}');
    pas.Pat_u.frmmain.imgBack8.OnClick = rtl.createCallback(pas.Pat_u.frmmain,"imgBack7Click");
    pas.Pat_u.frmmain.edtTBS1P1 = pas["Vcl.StdCtrls"].TEdit.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.edtTBS1P1.FName = "edtTBS1P1";
    $mod.Place(pas.Pat_u.frmmain.edtTBS1P1.H,pas.Pat_u.frmmain.tsResults8.H,'{"x": 37, "y": 65, "w": 126, "h": 27, "autosize": false, "readonly": true, "fontPx": 21, "fontName": "Arial", "fontColor": 0, "bold": false, "underline": false, "center": true}');
    pas.Pat_u.frmmain.edtTBS1P2 = pas["Vcl.StdCtrls"].TEdit.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.edtTBS1P2.FName = "edtTBS1P2";
    $mod.Place(pas.Pat_u.frmmain.edtTBS1P2.H,pas.Pat_u.frmmain.tsResults8.H,'{"x": 37, "y": 136, "w": 126, "h": 27, "autosize": false, "readonly": true, "fontPx": 21, "fontName": "Arial", "fontColor": 0, "bold": false, "underline": false, "center": true}');
    pas.Pat_u.frmmain.edtTBS1P3 = pas["Vcl.StdCtrls"].TEdit.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.edtTBS1P3.FName = "edtTBS1P3";
    $mod.Place(pas.Pat_u.frmmain.edtTBS1P3.H,pas.Pat_u.frmmain.tsResults8.H,'{"x": 37, "y": 283, "w": 126, "h": 27, "autosize": false, "readonly": true, "fontPx": 21, "fontName": "Arial", "fontColor": 0, "bold": false, "underline": false, "center": true}');
    pas.Pat_u.frmmain.edtTBS1P4 = pas["Vcl.StdCtrls"].TEdit.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.edtTBS1P4.FName = "edtTBS1P4";
    $mod.Place(pas.Pat_u.frmmain.edtTBS1P4.H,pas.Pat_u.frmmain.tsResults8.H,'{"x": 37, "y": 356, "w": 126, "h": 27, "autosize": false, "readonly": true, "fontPx": 21, "fontName": "Arial", "fontColor": 0, "bold": false, "underline": false, "center": true}');
    pas.Pat_u.frmmain.edtTBS2P1 = pas["Vcl.StdCtrls"].TEdit.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.edtTBS2P1.FName = "edtTBS2P1";
    $mod.Place(pas.Pat_u.frmmain.edtTBS2P1.H,pas.Pat_u.frmmain.tsResults8.H,'{"x": 192, "y": 100, "w": 126, "h": 28, "autosize": false, "readonly": true, "fontPx": 21, "fontName": "Arial", "fontColor": 0, "bold": false, "underline": false, "center": true}');
    pas.Pat_u.frmmain.edtTBS2P2 = pas["Vcl.StdCtrls"].TEdit.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.edtTBS2P2.FName = "edtTBS2P2";
    $mod.Place(pas.Pat_u.frmmain.edtTBS2P2.H,pas.Pat_u.frmmain.tsResults8.H,'{"x": 192, "y": 318, "w": 126, "h": 30, "autosize": false, "readonly": true, "fontPx": 21, "fontName": "Arial", "fontColor": 0, "bold": false, "underline": false, "center": true}');
    pas.Pat_u.frmmain.edtTBWinner = pas["Vcl.StdCtrls"].TEdit.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.edtTBWinner.FName = "edtTBWinner";
    $mod.Place(pas.Pat_u.frmmain.edtTBWinner.H,pas.Pat_u.frmmain.tsResults8.H,'{"x": 325, "y": 209, "w": 126, "h": 28, "autosize": false, "readonly": true, "fontPx": 21, "fontName": "Arial", "fontColor": 0, "bold": false, "underline": false, "center": true}');
    pas.Pat_u.frmmain.edtTBS1P5 = pas["Vcl.StdCtrls"].TEdit.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.edtTBS1P5.FName = "edtTBS1P5";
    $mod.Place(pas.Pat_u.frmmain.edtTBS1P5.H,pas.Pat_u.frmmain.tsResults8.H,'{"x": 533, "y": 65, "w": 126, "h": 27, "autosize": false, "readonly": true, "fontPx": 21, "fontName": "Arial", "fontColor": 0, "bold": false, "underline": false, "center": true}');
    pas.Pat_u.frmmain.edtTBS1P6 = pas["Vcl.StdCtrls"].TEdit.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.edtTBS1P6.FName = "edtTBS1P6";
    $mod.Place(pas.Pat_u.frmmain.edtTBS1P6.H,pas.Pat_u.frmmain.tsResults8.H,'{"x": 533, "y": 136, "w": 126, "h": 27, "autosize": false, "readonly": true, "fontPx": 21, "fontName": "Arial", "fontColor": 0, "bold": false, "underline": false, "center": true}');
    pas.Pat_u.frmmain.edtTBS1P7 = pas["Vcl.StdCtrls"].TEdit.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.edtTBS1P7.FName = "edtTBS1P7";
    $mod.Place(pas.Pat_u.frmmain.edtTBS1P7.H,pas.Pat_u.frmmain.tsResults8.H,'{"x": 533, "y": 283, "w": 126, "h": 27, "autosize": false, "readonly": true, "fontPx": 21, "fontName": "Arial", "fontColor": 0, "bold": false, "underline": false, "center": true}');
    pas.Pat_u.frmmain.edtTBS1P8 = pas["Vcl.StdCtrls"].TEdit.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.edtTBS1P8.FName = "edtTBS1P8";
    $mod.Place(pas.Pat_u.frmmain.edtTBS1P8.H,pas.Pat_u.frmmain.tsResults8.H,'{"x": 533, "y": 356, "w": 126, "h": 27, "autosize": false, "readonly": true, "fontPx": 21, "fontName": "Arial", "fontColor": 0, "bold": false, "underline": false, "center": true}');
    pas.Pat_u.frmmain.edtTBS2P3 = pas["Vcl.StdCtrls"].TEdit.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.edtTBS2P3.FName = "edtTBS2P3";
    $mod.Place(pas.Pat_u.frmmain.edtTBS2P3.H,pas.Pat_u.frmmain.tsResults8.H,'{"x": 379, "y": 100, "w": 126, "h": 28, "autosize": false, "readonly": true, "fontPx": 21, "fontName": "Arial", "fontColor": 0, "bold": false, "underline": false, "center": true}');
    pas.Pat_u.frmmain.edtTBS2P4 = pas["Vcl.StdCtrls"].TEdit.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.edtTBS2P4.FName = "edtTBS2P4";
    $mod.Place(pas.Pat_u.frmmain.edtTBS2P4.H,pas.Pat_u.frmmain.tsResults8.H,'{"x": 380, "y": 318, "w": 122, "h": 30, "autosize": false, "readonly": true, "fontPx": 21, "fontName": "Arial", "fontColor": 0, "bold": false, "underline": false, "center": true}');
    pas.Pat_u.frmmain.edtTBS3P1 = pas["Vcl.StdCtrls"].TEdit.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.edtTBS3P1.FName = "edtTBS3P1";
    $mod.Place(pas.Pat_u.frmmain.edtTBS3P1.H,pas.Pat_u.frmmain.tsResults8.H,'{"x": 286, "y": 155, "w": 124, "h": 27, "autosize": false, "readonly": true, "fontPx": 21, "fontName": "Arial", "fontColor": 0, "bold": false, "underline": false, "center": true}');
    pas.Pat_u.frmmain.edtTBS3P2 = pas["Vcl.StdCtrls"].TEdit.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.edtTBS3P2.FName = "edtTBS3P2";
    $mod.Place(pas.Pat_u.frmmain.edtTBS3P2.H,pas.Pat_u.frmmain.tsResults8.H,'{"x": 286, "y": 264, "w": 124, "h": 27, "autosize": false, "readonly": true, "fontPx": 21, "fontName": "Arial", "fontColor": 0, "bold": false, "underline": false, "center": true}');
    pas.Pat_u.frmmain.btnTBWinS1P1 = pas["Vcl.StdCtrls"].TButton.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.btnTBWinS1P1.FName = "btnTBWinS1P1";
    $mod.Place(pas.Pat_u.frmmain.btnTBWinS1P1.H,pas.Pat_u.frmmain.tsResults8.H,'{"x": 51, "y": 38, "w": 97, "h": 25, "text": "Winner", "fontPx": 16, "fontName": "Arial", "fontColor": 0, "bold": true, "underline": false}');
    pas.Pat_u.frmmain.btnTBWinS1P1.OnClick = rtl.createCallback(pas.Pat_u.frmmain,"btnTBWinS1P1Click");
    pas.Pat_u.frmmain.btnTBWinS1P2 = pas["Vcl.StdCtrls"].TButton.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.btnTBWinS1P2.FName = "btnTBWinS1P2";
    $mod.Place(pas.Pat_u.frmmain.btnTBWinS1P2.H,pas.Pat_u.frmmain.tsResults8.H,'{"x": 51, "y": 165, "w": 97, "h": 25, "text": "Winner", "fontPx": 16, "fontName": "Arial", "fontColor": 0, "bold": true, "underline": false}');
    pas.Pat_u.frmmain.btnTBWinS1P2.OnClick = rtl.createCallback(pas.Pat_u.frmmain,"btnTBWinS1P2Click");
    pas.Pat_u.frmmain.btnTBWinS1P3 = pas["Vcl.StdCtrls"].TButton.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.btnTBWinS1P3.FName = "btnTBWinS1P3";
    $mod.Place(pas.Pat_u.frmmain.btnTBWinS1P3.H,pas.Pat_u.frmmain.tsResults8.H,'{"x": 51, "y": 256, "w": 97, "h": 25, "text": "Winner", "fontPx": 16, "fontName": "Arial", "fontColor": 0, "bold": true, "underline": false}');
    pas.Pat_u.frmmain.btnTBWinS1P3.OnClick = rtl.createCallback(pas.Pat_u.frmmain,"btnTBWinS1P3Click");
    pas.Pat_u.frmmain.btnTBWinS1P4 = pas["Vcl.StdCtrls"].TButton.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.btnTBWinS1P4.FName = "btnTBWinS1P4";
    $mod.Place(pas.Pat_u.frmmain.btnTBWinS1P4.H,pas.Pat_u.frmmain.tsResults8.H,'{"x": 51, "y": 385, "w": 97, "h": 25, "text": "Winner", "fontPx": 16, "fontName": "Arial", "fontColor": 0, "bold": true, "underline": false}');
    pas.Pat_u.frmmain.btnTBWinS1P4.OnClick = rtl.createCallback(pas.Pat_u.frmmain,"btnTBWinS1P4Click");
    pas.Pat_u.frmmain.btnTBWinS1P5 = pas["Vcl.StdCtrls"].TButton.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.btnTBWinS1P5.FName = "btnTBWinS1P5";
    $mod.Place(pas.Pat_u.frmmain.btnTBWinS1P5.H,pas.Pat_u.frmmain.tsResults8.H,'{"x": 547, "y": 38, "w": 97, "h": 25, "text": "Winner", "fontPx": 16, "fontName": "Arial", "fontColor": 0, "bold": true, "underline": false}');
    pas.Pat_u.frmmain.btnTBWinS1P5.OnClick = rtl.createCallback(pas.Pat_u.frmmain,"btnTBWinS1P5Click");
    pas.Pat_u.frmmain.btnTBWinS1P6 = pas["Vcl.StdCtrls"].TButton.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.btnTBWinS1P6.FName = "btnTBWinS1P6";
    $mod.Place(pas.Pat_u.frmmain.btnTBWinS1P6.H,pas.Pat_u.frmmain.tsResults8.H,'{"x": 547, "y": 165, "w": 97, "h": 25, "text": "Winner", "fontPx": 16, "fontName": "Arial", "fontColor": 0, "bold": true, "underline": false}');
    pas.Pat_u.frmmain.btnTBWinS1P6.OnClick = rtl.createCallback(pas.Pat_u.frmmain,"btnTBWinS1P6Click");
    pas.Pat_u.frmmain.btnTBWinS1P7 = pas["Vcl.StdCtrls"].TButton.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.btnTBWinS1P7.FName = "btnTBWinS1P7";
    $mod.Place(pas.Pat_u.frmmain.btnTBWinS1P7.H,pas.Pat_u.frmmain.tsResults8.H,'{"x": 547, "y": 256, "w": 97, "h": 25, "text": "Winner", "fontPx": 16, "fontName": "Arial", "fontColor": 0, "bold": true, "underline": false}');
    pas.Pat_u.frmmain.btnTBWinS1P7.OnClick = rtl.createCallback(pas.Pat_u.frmmain,"btnTBWinS1P7Click");
    pas.Pat_u.frmmain.btnTBWinS1P8 = pas["Vcl.StdCtrls"].TButton.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.btnTBWinS1P8.FName = "btnTBWinS1P8";
    $mod.Place(pas.Pat_u.frmmain.btnTBWinS1P8.H,pas.Pat_u.frmmain.tsResults8.H,'{"x": 547, "y": 385, "w": 97, "h": 25, "text": "Winner", "fontPx": 16, "fontName": "Arial", "fontColor": 0, "bold": true, "underline": false}');
    pas.Pat_u.frmmain.btnTBWinS1P8.OnClick = rtl.createCallback(pas.Pat_u.frmmain,"btnTBWinS1P8Click");
    pas.Pat_u.frmmain.btnTBWinS2P1 = pas["Vcl.StdCtrls"].TButton.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.btnTBWinS2P1.FName = "btnTBWinS2P1";
    $mod.Place(pas.Pat_u.frmmain.btnTBWinS2P1.H,pas.Pat_u.frmmain.tsResults8.H,'{"x": 221, "y": 73, "w": 97, "h": 25, "text": "Winner", "fontPx": 16, "fontName": "Arial", "fontColor": 0, "bold": true, "underline": false}');
    pas.Pat_u.frmmain.btnTBWinS2P1.OnClick = rtl.createCallback(pas.Pat_u.frmmain,"btnTBWinS2P1Click");
    pas.Pat_u.frmmain.btnTBWinS2P2 = pas["Vcl.StdCtrls"].TButton.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.btnTBWinS2P2.FName = "btnTBWinS2P2";
    $mod.Place(pas.Pat_u.frmmain.btnTBWinS2P2.H,pas.Pat_u.frmmain.tsResults8.H,'{"x": 380, "y": 73, "w": 97, "h": 25, "text": "Winner", "fontPx": 16, "fontName": "Arial", "fontColor": 0, "bold": true, "underline": false}');
    pas.Pat_u.frmmain.btnTBWinS2P2.OnClick = rtl.createCallback(pas.Pat_u.frmmain,"btnTBWinS2P2Click");
    pas.Pat_u.frmmain.btnTBWinS2P3 = pas["Vcl.StdCtrls"].TButton.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.btnTBWinS2P3.FName = "btnTBWinS2P3";
    $mod.Place(pas.Pat_u.frmmain.btnTBWinS2P3.H,pas.Pat_u.frmmain.tsResults8.H,'{"x": 221, "y": 350, "w": 97, "h": 25, "text": "Winner", "fontPx": 16, "fontName": "Arial", "fontColor": 0, "bold": true, "underline": false}');
    pas.Pat_u.frmmain.btnTBWinS2P3.OnClick = rtl.createCallback(pas.Pat_u.frmmain,"btnTBWinS2P3Click");
    pas.Pat_u.frmmain.btnTBWinS2P4 = pas["Vcl.StdCtrls"].TButton.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.btnTBWinS2P4.FName = "btnTBWinS2P4";
    $mod.Place(pas.Pat_u.frmmain.btnTBWinS2P4.H,pas.Pat_u.frmmain.tsResults8.H,'{"x": 380, "y": 350, "w": 97, "h": 25, "text": "Winner", "fontPx": 16, "fontName": "Arial", "fontColor": 0, "bold": true, "underline": false}');
    pas.Pat_u.frmmain.btnTBWinS2P4.OnClick = rtl.createCallback(pas.Pat_u.frmmain,"btnTBWinS2P4Click");
    pas.Pat_u.frmmain.btnTBWinS3P1 = pas["Vcl.StdCtrls"].TButton.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.btnTBWinS3P1.FName = "btnTBWinS3P1";
    $mod.Place(pas.Pat_u.frmmain.btnTBWinS3P1.H,pas.Pat_u.frmmain.tsResults8.H,'{"x": 299, "y": 185, "w": 97, "h": 20, "text": "Winner", "fontPx": 16, "fontName": "Arial", "fontColor": 0, "bold": true, "underline": false}');
    pas.Pat_u.frmmain.btnTBWinS3P1.OnClick = rtl.createCallback(pas.Pat_u.frmmain,"btnTBWinS3P1Click");
    pas.Pat_u.frmmain.btnTBWinS3P2 = pas["Vcl.StdCtrls"].TButton.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.btnTBWinS3P2.FName = "btnTBWinS3P2";
    $mod.Place(pas.Pat_u.frmmain.btnTBWinS3P2.H,pas.Pat_u.frmmain.tsResults8.H,'{"x": 299, "y": 240, "w": 97, "h": 20, "text": "Winner", "fontPx": 16, "fontName": "Arial", "fontColor": 0, "bold": true, "underline": false}');
    pas.Pat_u.frmmain.btnTBWinS3P2.OnClick = rtl.createCallback(pas.Pat_u.frmmain,"btnTBWinS3P2Click");
    pas.Pat_u.frmmain.btnTBResults = pas["Vcl.StdCtrls"].TButton.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.btnTBResults.FName = "btnTBResults";
    $mod.Place(pas.Pat_u.frmmain.btnTBResults.H,pas.Pat_u.frmmain.tsResults8.H,'{"x": 248, "y": 3, "w": 193, "h": 38, "text": "Enter Results", "fontPx": 21, "fontName": "Arial", "fontColor": 0, "bold": true, "underline": false}');
    pas.Pat_u.frmmain.btnTBResults.OnClick = rtl.createCallback(pas.Pat_u.frmmain,"btnTBResultsClick");
    pas.Pat_u.frmmain.tsResults4 = pas["Vcl.ComCtrls"].TTabSheet.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.tsResults4.FName = "tsResults4";
    $mod.Place(pas.Pat_u.frmmain.tsResults4.H,pas.Pat_u.frmmain.pcmain.H,'{"x": 4, "y": 24, "w": 700, "h": 451}');
    pas.Pat_u.frmmain.imgBG12 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.imgBG12.FName = "imgBG12";
    $mod.Place(pas.Pat_u.frmmain.imgBG12.H,pas.Pat_u.frmmain.tsResults4.H,'{"x": 0, "y": 0, "w": 697, "h": 446, "pic": "dfm_frmmain_imgbg12", "stretch": true}');
    pas.Pat_u.frmmain.imgBack7 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.imgBack7.FName = "imgBack7";
    $mod.Place(pas.Pat_u.frmmain.imgBack7.H,pas.Pat_u.frmmain.tsResults4.H,'{"x": 3, "y": 4, "w": 62, "h": 30, "pic": "dfm_frmmain_imgback7", "stretch": true, "proportional": true}');
    pas.Pat_u.frmmain.imgBack7.OnClick = rtl.createCallback(pas.Pat_u.frmmain,"imgBack7Click");
    pas.Pat_u.frmmain.btnTB4WinS1P1 = pas["Vcl.StdCtrls"].TButton.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.btnTB4WinS1P1.FName = "btnTB4WinS1P1";
    $mod.Place(pas.Pat_u.frmmain.btnTB4WinS1P1.H,pas.Pat_u.frmmain.tsResults4.H,'{"x": 30, "y": 40, "w": 125, "h": 25, "text": "Winner", "fontPx": 16, "fontName": "Arial", "fontColor": 0, "bold": true, "underline": false}');
    pas.Pat_u.frmmain.btnTB4WinS1P1.OnClick = rtl.createCallback(pas.Pat_u.frmmain,"btnTB4WinS1P1Click");
    pas.Pat_u.frmmain.btnTB4WinS1P2 = pas["Vcl.StdCtrls"].TButton.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.btnTB4WinS1P2.FName = "btnTB4WinS1P2";
    $mod.Place(pas.Pat_u.frmmain.btnTB4WinS1P2.H,pas.Pat_u.frmmain.tsResults4.H,'{"x": 29, "y": 378, "w": 125, "h": 25, "text": "Winner", "fontPx": 16, "fontName": "Arial", "fontColor": 0, "bold": true, "underline": false}');
    pas.Pat_u.frmmain.btnTB4WinS1P2.OnClick = rtl.createCallback(pas.Pat_u.frmmain,"btnTB4WinS1P2Click");
    pas.Pat_u.frmmain.btnTB4WinS1P3 = pas["Vcl.StdCtrls"].TButton.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.btnTB4WinS1P3.FName = "btnTB4WinS1P3";
    $mod.Place(pas.Pat_u.frmmain.btnTB4WinS1P3.H,pas.Pat_u.frmmain.tsResults4.H,'{"x": 542, "y": 40, "w": 125, "h": 25, "text": "Winner", "fontPx": 16, "fontName": "Arial", "fontColor": 0, "bold": true, "underline": false}');
    pas.Pat_u.frmmain.btnTB4WinS1P3.OnClick = rtl.createCallback(pas.Pat_u.frmmain,"btnTB4WinS1P3Click");
    pas.Pat_u.frmmain.btnTB4WinS1P4 = pas["Vcl.StdCtrls"].TButton.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.btnTB4WinS1P4.FName = "btnTB4WinS1P4";
    $mod.Place(pas.Pat_u.frmmain.btnTB4WinS1P4.H,pas.Pat_u.frmmain.tsResults4.H,'{"x": 537, "y": 378, "w": 125, "h": 25, "text": "Winner", "fontPx": 16, "fontName": "Arial", "fontColor": 0, "bold": true, "underline": false}');
    pas.Pat_u.frmmain.btnTB4WinS1P4.OnClick = rtl.createCallback(pas.Pat_u.frmmain,"btnTB4WinS1P4Click");
    pas.Pat_u.frmmain.btnTB4WinS2P1 = pas["Vcl.StdCtrls"].TButton.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.btnTB4WinS2P1.FName = "btnTB4WinS2P1";
    $mod.Place(pas.Pat_u.frmmain.btnTB4WinS2P1.H,pas.Pat_u.frmmain.tsResults4.H,'{"x": 26, "y": 208, "w": 125, "h": 25, "text": "Winner", "fontPx": 16, "fontName": "Arial", "fontColor": 0, "bold": true, "underline": false}');
    pas.Pat_u.frmmain.btnTB4WinS2P1.OnClick = rtl.createCallback(pas.Pat_u.frmmain,"btnTB4WinS2P1Click");
    pas.Pat_u.frmmain.btnTB4WinS2P2 = pas["Vcl.StdCtrls"].TButton.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.btnTB4WinS2P2.FName = "btnTB4WinS2P2";
    $mod.Place(pas.Pat_u.frmmain.btnTB4WinS2P2.H,pas.Pat_u.frmmain.tsResults4.H,'{"x": 549, "y": 208, "w": 125, "h": 25, "text": "Winner", "fontPx": 16, "fontName": "Arial", "fontColor": 0, "bold": true, "underline": false}');
    pas.Pat_u.frmmain.btnTB4WinS2P2.OnClick = rtl.createCallback(pas.Pat_u.frmmain,"btnTB4WinS2P2Click");
    pas.Pat_u.frmmain.edtTB4WinS1P1 = pas["Vcl.StdCtrls"].TEdit.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.edtTB4WinS1P1.FName = "edtTB4WinS1P1";
    $mod.Place(pas.Pat_u.frmmain.edtTB4WinS1P1.H,pas.Pat_u.frmmain.tsResults4.H,'{"x": 29, "y": 68, "w": 126, "h": 27, "autosize": false, "readonly": true, "fontPx": 21, "fontName": "Arial", "fontColor": 0, "bold": false, "underline": false, "center": true}');
    pas.Pat_u.frmmain.edtTB4WinS1P2 = pas["Vcl.StdCtrls"].TEdit.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.edtTB4WinS1P2.FName = "edtTB4WinS1P2";
    $mod.Place(pas.Pat_u.frmmain.edtTB4WinS1P2.H,pas.Pat_u.frmmain.tsResults4.H,'{"x": 29, "y": 348, "w": 126, "h": 27, "autosize": false, "readonly": true, "fontPx": 21, "fontName": "Arial", "fontColor": 0, "bold": false, "underline": false, "center": true}');
    pas.Pat_u.frmmain.edtTB4WinS1P4 = pas["Vcl.StdCtrls"].TEdit.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.edtTB4WinS1P4.FName = "edtTB4WinS1P4";
    $mod.Place(pas.Pat_u.frmmain.edtTB4WinS1P4.H,pas.Pat_u.frmmain.tsResults4.H,'{"x": 537, "y": 348, "w": 126, "h": 27, "autosize": false, "readonly": true, "fontPx": 21, "fontName": "Arial", "fontColor": 0, "bold": false, "underline": false, "center": true}');
    pas.Pat_u.frmmain.edtTB4WinS1P3 = pas["Vcl.StdCtrls"].TEdit.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.edtTB4WinS1P3.FName = "edtTB4WinS1P3";
    $mod.Place(pas.Pat_u.frmmain.edtTB4WinS1P3.H,pas.Pat_u.frmmain.tsResults4.H,'{"x": 542, "y": 68, "w": 126, "h": 27, "autosize": false, "readonly": true, "fontPx": 21, "fontName": "Arial", "fontColor": 0, "bold": false, "underline": false, "center": true}');
    pas.Pat_u.frmmain.edtTB4WinS2P1 = pas["Vcl.StdCtrls"].TEdit.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.edtTB4WinS2P1.FName = "edtTB4WinS2P1";
    $mod.Place(pas.Pat_u.frmmain.edtTB4WinS2P1.H,pas.Pat_u.frmmain.tsResults4.H,'{"x": 153, "y": 207, "w": 126, "h": 27, "autosize": false, "readonly": true, "fontPx": 21, "fontName": "Arial", "fontColor": 0, "bold": false, "underline": false, "center": true}');
    pas.Pat_u.frmmain.edtTB4WinS2P2 = pas["Vcl.StdCtrls"].TEdit.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.edtTB4WinS2P2.FName = "edtTB4WinS2P2";
    $mod.Place(pas.Pat_u.frmmain.edtTB4WinS2P2.H,pas.Pat_u.frmmain.tsResults4.H,'{"x": 421, "y": 207, "w": 126, "h": 27, "autosize": false, "readonly": true, "fontPx": 21, "fontName": "Arial", "fontColor": 0, "bold": false, "underline": false, "center": true}');
    pas.Pat_u.frmmain.edtTB4Winner = pas["Vcl.StdCtrls"].TEdit.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.edtTB4Winner.FName = "edtTB4Winner";
    $mod.Place(pas.Pat_u.frmmain.edtTB4Winner.H,pas.Pat_u.frmmain.tsResults4.H,'{"x": 287, "y": 139, "w": 126, "h": 27, "autosize": false, "readonly": true, "fontPx": 21, "fontName": "Arial", "fontColor": 0, "bold": false, "underline": false, "center": true}');
    pas.Pat_u.frmmain.btnTB4Results = pas["Vcl.StdCtrls"].TButton.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.btnTB4Results.FName = "btnTB4Results";
    $mod.Place(pas.Pat_u.frmmain.btnTB4Results.H,pas.Pat_u.frmmain.tsResults4.H,'{"x": 248, "y": 11, "w": 193, "h": 38, "text": "Enter Results", "fontPx": 21, "fontName": "Arial", "fontColor": 0, "bold": true, "underline": false}');
    pas.Pat_u.frmmain.btnTB4Results.OnClick = rtl.createCallback(pas.Pat_u.frmmain,"btnTB4ResultsClick");
    pas.Pat_u.frmmain.tsViewPastTournaments = pas["Vcl.ComCtrls"].TTabSheet.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.tsViewPastTournaments.FName = "tsViewPastTournaments";
    $mod.Place(pas.Pat_u.frmmain.tsViewPastTournaments.H,pas.Pat_u.frmmain.pcmain.H,'{"x": 4, "y": 24, "w": 700, "h": 451}');
    pas.Pat_u.frmmain.imgBG14 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.imgBG14.FName = "imgBG14";
    $mod.Place(pas.Pat_u.frmmain.imgBG14.H,pas.Pat_u.frmmain.tsViewPastTournaments.H,'{"x": 0, "y": 0, "w": 697, "h": 446, "pic": "dfm_frmmain_imgbg14", "stretch": true}');
    pas.Pat_u.frmmain.imgBack15 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.imgBack15.FName = "imgBack15";
    $mod.Place(pas.Pat_u.frmmain.imgBack15.H,pas.Pat_u.frmmain.tsViewPastTournaments.H,'{"x": 3, "y": 3, "w": 62, "h": 30, "pic": "dfm_frmmain_imgback15", "stretch": true, "proportional": true}');
    pas.Pat_u.frmmain.imgBack15.OnClick = rtl.createCallback(pas.Pat_u.frmmain,"imgBack15Click");
    pas.Pat_u.frmmain.lblPTView = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.lblPTView.FName = "lblPTView";
    $mod.Place(pas.Pat_u.frmmain.lblPTView.H,pas.Pat_u.frmmain.tsViewPastTournaments.H,'{"x": 202, "y": 24, "w": 268, "h": 29, "text": "View past Tournaments", "fontPx": 24, "fontName": "Arial", "fontColor": 16777215, "bold": true, "underline": false}');
    pas.Pat_u.frmmain.scrlbxPastTournament = pas["Vcl.Forms"].TScrollBox.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.scrlbxPastTournament.FName = "scrlbxPastTournament";
    $mod.Place(pas.Pat_u.frmmain.scrlbxPastTournament.H,pas.Pat_u.frmmain.tsViewPastTournaments.H,'{"x": 160, "y": 88, "w": 369, "h": 281, "flat": true, "scrollTop": 0}');
    pas.Pat_u.frmmain.imgPTBG = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.imgPTBG.FName = "imgPTBG";
    $mod.Place(pas.Pat_u.frmmain.imgPTBG.H,pas.Pat_u.frmmain.scrlbxPastTournament.H,'{"x": 0, "y": 0, "w": 368, "h": 277, "pic": "dfm_frmmain_imgptbg", "stretch": true}');
    pas.Pat_u.frmmain.tsUserProfile = pas["Vcl.ComCtrls"].TTabSheet.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.tsUserProfile.FName = "tsUserProfile";
    $mod.Place(pas.Pat_u.frmmain.tsUserProfile.H,pas.Pat_u.frmmain.pcmain.H,'{"x": 4, "y": 24, "w": 700, "h": 451}');
    pas.Pat_u.frmmain.imgBG15 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.imgBG15.FName = "imgBG15";
    $mod.Place(pas.Pat_u.frmmain.imgBG15.H,pas.Pat_u.frmmain.tsUserProfile.H,'{"x": 0, "y": 0, "w": 697, "h": 446, "pic": "dfm_frmmain_imgbg15", "stretch": true}');
    pas.Pat_u.frmmain.imgBack13 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.imgBack13.FName = "imgBack13";
    $mod.Place(pas.Pat_u.frmmain.imgBack13.H,pas.Pat_u.frmmain.tsUserProfile.H,'{"x": 3, "y": 3, "w": 62, "h": 30, "pic": "dfm_frmmain_imgback13", "stretch": true, "proportional": true}');
    pas.Pat_u.frmmain.imgBack13.OnClick = rtl.createCallback(pas.Pat_u.frmmain,"imgBack13Click");
    pas.Pat_u.frmmain.edtMPUsername = pas["Vcl.StdCtrls"].TEdit.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.edtMPUsername.FName = "edtMPUsername";
    $mod.Place(pas.Pat_u.frmmain.edtMPUsername.H,pas.Pat_u.frmmain.tsUserProfile.H,'{"x": 201, "y": 52, "w": 275, "h": 63, "autosize": false, "readonly": true, "color": 4336673, "fontPx": 53, "fontName": "Arial", "fontColor": 12632256, "bold": true, "underline": false, "center": true' + "}");
    pas.Pat_u.frmmain.edtMPFirstName = pas["Vcl.StdCtrls"].TEdit.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.edtMPFirstName.FName = "edtMPFirstName";
    $mod.Place(pas.Pat_u.frmmain.edtMPFirstName.H,pas.Pat_u.frmmain.tsUserProfile.H,'{"x": 101, "y": 155, "w": 201, "h": 33, "autosize": false, "readonly": true, "textValue": "Name:", "color": 4008736, "fontPx": 23, "fontName": "Arial", "fontColor": 16777215, "bold": true, "underline"' + ": false}");
    pas.Pat_u.frmmain.edtMPLastName = pas["Vcl.StdCtrls"].TEdit.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.edtMPLastName.FName = "edtMPLastName";
    $mod.Place(pas.Pat_u.frmmain.edtMPLastName.H,pas.Pat_u.frmmain.tsUserProfile.H,'{"x": 387, "y": 155, "w": 202, "h": 33, "autosize": false, "readonly": true, "textValue": "Surname:", "color": 4008736, "fontPx": 23, "fontName": "Arial", "fontColor": 16777215, "bold": true, "underli' + 'ne": false}');
    pas.Pat_u.frmmain.edtMPRating = pas["Vcl.StdCtrls"].TEdit.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.edtMPRating.FName = "edtMPRating";
    $mod.Place(pas.Pat_u.frmmain.edtMPRating.H,pas.Pat_u.frmmain.tsUserProfile.H,'{"x": 234, "y": 228, "w": 203, "h": 33, "autosize": false, "readonly": true, "textValue": "Rating:", "color": 4008736, "fontPx": 23, "fontName": "Arial", "fontColor": 16777215, "bold": true, "underlin' + 'e": false}');
    pas.Pat_u.frmmain.btnMP = pas["Vcl.StdCtrls"].TButton.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.btnMP.FName = "btnMP";
    $mod.Place(pas.Pat_u.frmmain.btnMP.H,pas.Pat_u.frmmain.tsUserProfile.H,'{"x": 235, "y": 362, "w": 202, "h": 30, "text": "Past Tournaments", "fontPx": 21, "fontName": "Arial", "fontColor": 0, "bold": true, "underline": false}');
    pas.Pat_u.frmmain.btnMP.OnClick = rtl.createCallback(pas.Pat_u.frmmain,"btnMPClick");
    pas.Pat_u.frmmain.btn7 = pas["Vcl.StdCtrls"].TButton.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.btn7.FName = "btn7";
    $mod.Place(pas.Pat_u.frmmain.btn7.H,pas.Pat_u.frmmain.tsUserProfile.H,'{"x": 596, "y": 3, "w": 101, "h": 30, "text": "Log out", "fontPx": 19, "fontName": "Arial", "fontColor": 0, "bold": true, "underline": false}');
    pas.Pat_u.frmmain.btn7.OnClick = rtl.createCallback(pas.Pat_u.frmmain,"btn7Click");
    pas.Pat_u.frmmain.tsTournamentsDB = pas["Vcl.ComCtrls"].TTabSheet.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.tsTournamentsDB.FName = "tsTournamentsDB";
    $mod.Place(pas.Pat_u.frmmain.tsTournamentsDB.H,pas.Pat_u.frmmain.pcmain.H,'{"x": 4, "y": 24, "w": 700, "h": 451}');
    pas.Pat_u.frmmain.imgBG16 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.imgBG16.FName = "imgBG16";
    $mod.Place(pas.Pat_u.frmmain.imgBG16.H,pas.Pat_u.frmmain.tsTournamentsDB.H,'{"x": 0, "y": 0, "w": 697, "h": 446, "pic": "dfm_frmmain_imgbg16", "stretch": true}');
    pas.Pat_u.frmmain.imgBack11 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.imgBack11.FName = "imgBack11";
    $mod.Place(pas.Pat_u.frmmain.imgBack11.H,pas.Pat_u.frmmain.tsTournamentsDB.H,'{"x": 3, "y": 3, "w": 62, "h": 30, "pic": "dfm_frmmain_imgback11", "stretch": true, "proportional": true}');
    pas.Pat_u.frmmain.imgBack11.OnClick = rtl.createCallback(pas.Pat_u.frmmain,"imgBack11Click");
    pas.Pat_u.frmmain.dbgrdTDB = pas["Vcl.DBGrids"].TDBGrid.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.dbgrdTDB.FName = "dbgrdTDB";
    $mod.Place(pas.Pat_u.frmmain.dbgrdTDB.H,pas.Pat_u.frmmain.tsTournamentsDB.H,'{"x": 56, "y": 31, "w": 593, "h": 210}');
    pas.Pat_u.frmmain.pnlPnlTDSearch = pas["Vcl.ExtCtrls"].TPanel.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.pnlPnlTDSearch.FName = "pnlPnlTDSearch";
    $mod.Place(pas.Pat_u.frmmain.pnlPnlTDSearch.H,pas.Pat_u.frmmain.tsTournamentsDB.H,'{"x": 224, "y": 278, "w": 225, "h": 73}');
    pas.Pat_u.frmmain.btnTDSearch = pas["Vcl.StdCtrls"].TButton.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.btnTDSearch.FName = "btnTDSearch";
    $mod.Place(pas.Pat_u.frmmain.btnTDSearch.H,pas.Pat_u.frmmain.pnlPnlTDSearch.H,'{"x": 69, "y": 40, "w": 81, "h": 25, "text": "Search", "fontPx": 19, "fontName": "Arial", "fontColor": 0, "bold": true, "underline": false}');
    pas.Pat_u.frmmain.btnTDSearch.OnClick = rtl.createCallback(pas.Pat_u.frmmain,"btnTDSearchClick");
    pas.Pat_u.frmmain.edtTDBSearch = pas["Vcl.StdCtrls"].TEdit.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.edtTDBSearch.FName = "edtTDBSearch";
    $mod.Place(pas.Pat_u.frmmain.edtTDBSearch.H,pas.Pat_u.frmmain.pnlPnlTDSearch.H,'{"x": 8, "y": 8, "w": 209, "h": 26, "textHint": "Search for Tournament key", "fontPx": 16, "fontName": "Arial", "fontColor": 0, "bold": false, "underline": false, "center": true}');
    pas.Pat_u.frmmain.btnTDFilter = pas["Vcl.StdCtrls"].TButton.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.btnTDFilter.FName = "btnTDFilter";
    $mod.Place(pas.Pat_u.frmmain.btnTDFilter.H,pas.Pat_u.frmmain.tsTournamentsDB.H,'{"x": 75, "y": 269, "w": 75, "h": 25, "text": "Filter", "fontPx": 19, "fontName": "Arial", "fontColor": 0, "bold": true, "underline": false}');
    pas.Pat_u.frmmain.btnTDFilter.OnClick = rtl.createCallback(pas.Pat_u.frmmain,"btnTDFilterClick");
    pas.Pat_u.frmmain.btnTDFirst = pas["Vcl.StdCtrls"].TButton.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.btnTDFirst.FName = "btnTDFirst";
    $mod.Place(pas.Pat_u.frmmain.btnTDFirst.H,pas.Pat_u.frmmain.tsTournamentsDB.H,'{"x": 255, "y": 247, "w": 25, "h": 25, "text": "|<", "fontPx": 16, "fontName": "Arial", "fontColor": 0, "bold": true, "underline": false}');
    pas.Pat_u.frmmain.btnTDFirst.OnClick = rtl.createCallback(pas.Pat_u.frmmain,"btnTDFirstClick");
    pas.Pat_u.frmmain.btnTDPrior = pas["Vcl.StdCtrls"].TButton.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.btnTDPrior.FName = "btnTDPrior";
    $mod.Place(pas.Pat_u.frmmain.btnTDPrior.H,pas.Pat_u.frmmain.tsTournamentsDB.H,'{"x": 286, "y": 247, "w": 25, "h": 25, "text": "<", "fontPx": 19, "fontName": "Arial", "fontColor": 0, "bold": true, "underline": false}');
    pas.Pat_u.frmmain.btnTDPrior.OnClick = rtl.createCallback(pas.Pat_u.frmmain,"btnTDPriorClick");
    pas.Pat_u.frmmain.btnTDNext = pas["Vcl.StdCtrls"].TButton.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.btnTDNext.FName = "btnTDNext";
    $mod.Place(pas.Pat_u.frmmain.btnTDNext.H,pas.Pat_u.frmmain.tsTournamentsDB.H,'{"x": 363, "y": 247, "w": 25, "h": 25, "text": ">", "fontPx": 16, "fontName": "Arial", "fontColor": 0, "bold": true, "underline": false}');
    pas.Pat_u.frmmain.btnTDNext.OnClick = rtl.createCallback(pas.Pat_u.frmmain,"btnTDNextClick");
    pas.Pat_u.frmmain.btnTDLast = pas["Vcl.StdCtrls"].TButton.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.btnTDLast.FName = "btnTDLast";
    $mod.Place(pas.Pat_u.frmmain.btnTDLast.H,pas.Pat_u.frmmain.tsTournamentsDB.H,'{"x": 394, "y": 247, "w": 25, "h": 25, "text": ">|", "fontPx": 16, "fontName": "Arial", "fontColor": 0, "bold": true, "underline": false}');
    pas.Pat_u.frmmain.btnTDLast.OnClick = rtl.createCallback(pas.Pat_u.frmmain,"btnTDLastClick");
    pas.Pat_u.frmmain.btnTDBSort = pas["Vcl.StdCtrls"].TButton.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.btnTDBSort.FName = "btnTDBSort";
    $mod.Place(pas.Pat_u.frmmain.btnTDBSort.H,pas.Pat_u.frmmain.tsTournamentsDB.H,'{"x": 528, "y": 269, "w": 75, "h": 25, "text": "Sort", "fontPx": 19, "fontName": "Arial", "fontColor": 0, "bold": true, "underline": false}');
    pas.Pat_u.frmmain.btnTDBSort.OnClick = rtl.createCallback(pas.Pat_u.frmmain,"btnTDBSortClick");
    pas.Pat_u.frmmain.pnlTDFilter = pas["Vcl.ExtCtrls"].TPanel.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.pnlTDFilter.FName = "pnlTDFilter";
    $mod.Place(pas.Pat_u.frmmain.pnlTDFilter.H,pas.Pat_u.frmmain.tsTournamentsDB.H,'{"x": 24, "y": 300, "w": 185, "h": 85}');
    pas.Pat_u.frmmain.rgpFilterTDB = pas["Vcl.ExtCtrls"].TRadioGroup.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.rgpFilterTDB.FName = "rgpFilterTDB";
    $mod.Place(pas.Pat_u.frmmain.rgpFilterTDB.H,pas.Pat_u.frmmain.pnlTDFilter.H,'{"x": 0, "y": 0, "w": 177, "h": 81, "items": ["No filter", "Not Started", "Finished", "Stage 1", "Stage 2", "Stage 3"], "columns": 2, "itemIndex": 0, "text": "Tournament Status"}');
    pas.Pat_u.frmmain.pnlTDSort = pas["Vcl.ExtCtrls"].TPanel.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.pnlTDSort.FName = "pnlTDSort";
    $mod.Place(pas.Pat_u.frmmain.pnlTDSort.H,pas.Pat_u.frmmain.tsTournamentsDB.H,'{"x": 464, "y": 300, "w": 222, "h": 101}');
    pas.Pat_u.frmmain.rgpSortTDB = pas["Vcl.ExtCtrls"].TRadioGroup.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.rgpSortTDB.FName = "rgpSortTDB";
    $mod.Place(pas.Pat_u.frmmain.rgpSortTDB.H,pas.Pat_u.frmmain.pnlTDSort.H,'{"x": 0, "y": 0, "w": 217, "h": 100, "items": ["Name (ASC)", "Location (ASC)", "Organiser (ASC)", "Date (ASC)", "Name (DESC)", "Location (DESC)", "Organiser (DESC)", "Date (DESC)"], "columns": 2, "ite' + 'mIndex": 0, "text": "Sort by:", "fontPx": 11, "fontName": "Segoe UI", "fontColor": 0, "bold": false, "underline": false}');
    pas.Pat_u.frmmain.ADOMain = pas["Data.Win.ADODB"].TADOTable.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.ADOMain.FName = "ADOMain";
    pas.Pat_u.frmmain.ADOMain.SetTable("Users");
    pas.Pat_u.frmmain.DataSource1 = pas["Data.DB"].TDataSource.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.DataSource1.FName = "DataSource1";
    pas.Pat_u.frmmain.dlgOpenPic1 = pas["Vcl.ExtDlgs"].TOpenPictureDialog.$create("Create$1",[pas.Pat_u.frmmain]);
    pas.Pat_u.frmmain.dlgOpenPic1.FName = "dlgOpenPic1";
    pas.Templates_u.frmtemplates = pas.Templates_u.Tfrmtemplates.$create("Create$1",[null]);
    pas.Templates_u.frmtemplates.FName = "frmtemplates";
    $mod.Init(pas.Templates_u.frmtemplates.H,'{"w": 552, "h": 351, "text": "frmtemplates", "color": 15790320, "fontPx": 11, "fontName": "Tahoma"}');
    pas.Templates_u.frmtemplates.imgBG1 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.Templates_u.frmtemplates]);
    pas.Templates_u.frmtemplates.imgBG1.FName = "imgBG1";
    $mod.Place(pas.Templates_u.frmtemplates.imgBG1.H,pas.Templates_u.frmtemplates.H,'{"x": 0, "y": -20, "w": 552, "h": 377, "pic": "dfm_frmtemplates_imgbg1", "stretch": true, "proportional": true}');
    pas.Templates_u.frmtemplates.lblSelect1 = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.Templates_u.frmtemplates]);
    pas.Templates_u.frmtemplates.lblSelect1.FName = "lblSelect1";
    $mod.Place(pas.Templates_u.frmtemplates.lblSelect1.H,pas.Templates_u.frmtemplates.H,'{"x": 24, "y": 87, "w": 153, "h": 20, "autosize": false, "text": "Select", "fontPx": 16, "fontName": "Arial Narrow", "fontColor": 16777215, "bold": false, "underline": false, "center": true}');
    pas.Templates_u.frmtemplates.lblSelect1.OnClick = rtl.createCallback(pas.Templates_u.frmtemplates,"lblSelect1Click");
    pas.Templates_u.frmtemplates.lblSelect2 = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.Templates_u.frmtemplates]);
    pas.Templates_u.frmtemplates.lblSelect2.FName = "lblSelect2";
    $mod.Place(pas.Templates_u.frmtemplates.lblSelect2.H,pas.Templates_u.frmtemplates.H,'{"x": 200, "y": 87, "w": 153, "h": 20, "autosize": false, "text": "Select", "fontPx": 16, "fontName": "Arial Narrow", "fontColor": 16777215, "bold": false, "underline": false, "center": true}');
    pas.Templates_u.frmtemplates.lblSelect2.OnClick = rtl.createCallback(pas.Templates_u.frmtemplates,"lblSelect2Click");
    pas.Templates_u.frmtemplates.lblSelect3 = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.Templates_u.frmtemplates]);
    pas.Templates_u.frmtemplates.lblSelect3.FName = "lblSelect3";
    $mod.Place(pas.Templates_u.frmtemplates.lblSelect3.H,pas.Templates_u.frmtemplates.H,'{"x": 378, "y": 87, "w": 153, "h": 20, "autosize": false, "text": "Select", "fontPx": 16, "fontName": "Arial Narrow", "fontColor": 16777215, "bold": false, "underline": false, "center": true}');
    pas.Templates_u.frmtemplates.lblSelect3.OnClick = rtl.createCallback(pas.Templates_u.frmtemplates,"lblSelect3Click");
    pas.choosetimecontrol_u.frmChooseTimeControl = pas.choosetimecontrol_u.TfrmChooseTimeControl.$create("Create$1",[null]);
    pas.choosetimecontrol_u.frmChooseTimeControl.FName = "frmChooseTimeControl";
    $mod.Init(pas.choosetimecontrol_u.frmChooseTimeControl.H,'{"w": 355, "h": 386, "text": "frmChooseTimeControl", "color": 15790320, "fontPx": 11, "fontName": "Tahoma"}');
    pas.choosetimecontrol_u.frmChooseTimeControl.OnClose = rtl.createCallback(pas.choosetimecontrol_u.frmChooseTimeControl,"FormClose");
    pas.choosetimecontrol_u.frmChooseTimeControl.imgBG1 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.choosetimecontrol_u.frmChooseTimeControl]);
    pas.choosetimecontrol_u.frmChooseTimeControl.imgBG1.FName = "imgBG1";
    $mod.Place(pas.choosetimecontrol_u.frmChooseTimeControl.imgBG1.H,pas.choosetimecontrol_u.frmChooseTimeControl.H,'{"x": 1, "y": 0, "w": 353, "h": 385, "pic": "dfm_frmchoosetimecontrol_imgbg1", "stretch": true}');
    pas.choosetimecontrol_u.frmChooseTimeControl.lblMinutes = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.choosetimecontrol_u.frmChooseTimeControl]);
    pas.choosetimecontrol_u.frmChooseTimeControl.lblMinutes.FName = "lblMinutes";
    $mod.Place(pas.choosetimecontrol_u.frmChooseTimeControl.lblMinutes.H,pas.choosetimecontrol_u.frmChooseTimeControl.H,'{"x": 76, "y": 30, "w": 205, "h": 32, "text": "Minutes per Side", "fontPx": 27, "fontName": "Arial", "fontColor": 8421504, "bold": false, "underline": false}');
    pas.choosetimecontrol_u.frmChooseTimeControl.lblSeconds = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.choosetimecontrol_u.frmChooseTimeControl]);
    pas.choosetimecontrol_u.frmChooseTimeControl.lblSeconds.FName = "lblSeconds";
    $mod.Place(pas.choosetimecontrol_u.frmChooseTimeControl.lblSeconds.H,pas.choosetimecontrol_u.frmChooseTimeControl.H,'{"x": 50, "y": 140, "w": 264, "h": 32, "text": "Increment in Seconds", "fontPx": 27, "fontName": "Arial", "fontColor": 8421504, "bold": false, "underline": false}');
    pas.choosetimecontrol_u.frmChooseTimeControl.sedInitialTime = pas["Vcl.Samples.Spin"].TSpinEdit.$create("Create$1",[pas.choosetimecontrol_u.frmChooseTimeControl]);
    pas.choosetimecontrol_u.frmChooseTimeControl.sedInitialTime.FName = "sedInitialTime";
    $mod.Place(pas.choosetimecontrol_u.frmChooseTimeControl.sedInitialTime.H,pas.choosetimecontrol_u.frmChooseTimeControl.H,'{"x": 64, "y": 68, "w": 233, "h": 60, "autosize": false, "min": 1, "max": 120, "value": 1, "color": 3810843, "fontPx": 35, "fontName": "Arial Black", "fontColor": 12632256, "bold": true, "underline": ' + "false}");
    pas.choosetimecontrol_u.frmChooseTimeControl.sedIncrement = pas["Vcl.Samples.Spin"].TSpinEdit.$create("Create$1",[pas.choosetimecontrol_u.frmChooseTimeControl]);
    pas.choosetimecontrol_u.frmChooseTimeControl.sedIncrement.FName = "sedIncrement";
    $mod.Place(pas.choosetimecontrol_u.frmChooseTimeControl.sedIncrement.H,pas.choosetimecontrol_u.frmChooseTimeControl.H,'{"x": 64, "y": 180, "w": 233, "h": 60, "autosize": false, "min": 0, "max": 60, "value": 0, "color": 3810843, "fontPx": 35, "fontName": "Arial Black", "fontColor": 12632256, "bold": true, "underline": ' + "false}");
    pas.choosetimecontrol_u.frmChooseTimeControl.btnSelectTime = pas["Vcl.StdCtrls"].TButton.$create("Create$1",[pas.choosetimecontrol_u.frmChooseTimeControl]);
    pas.choosetimecontrol_u.frmChooseTimeControl.btnSelectTime.FName = "btnSelectTime";
    $mod.Place(pas.choosetimecontrol_u.frmChooseTimeControl.btnSelectTime.H,pas.choosetimecontrol_u.frmChooseTimeControl.H,'{"x": 44, "y": 290, "w": 274, "h": 57, "text": "Select Time Control", "fontPx": 33, "fontName": "Arial Narrow", "fontColor": 0, "bold": true, "underline": false}');
    pas.choosetimecontrol_u.frmChooseTimeControl.btnSelectTime.OnClick = rtl.createCallback(pas.choosetimecontrol_u.frmChooseTimeControl,"btnSelectTimeClick");
    pas.TourPassword_u.frmTourPassword = pas.TourPassword_u.TfrmTourPassword.$create("Create$1",[null]);
    pas.TourPassword_u.frmTourPassword.FName = "frmTourPassword";
    $mod.Init(pas.TourPassword_u.frmTourPassword.H,'{"w": 218, "h": 113, "text": "", "color": 15790320, "fontPx": 11, "fontName": "Tahoma"}');
    pas.TourPassword_u.frmTourPassword.imgBG1 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.TourPassword_u.frmTourPassword]);
    pas.TourPassword_u.frmTourPassword.imgBG1.FName = "imgBG1";
    $mod.Place(pas.TourPassword_u.frmTourPassword.imgBG1.H,pas.TourPassword_u.frmTourPassword.H,'{"x": 0, "y": 0, "w": 218, "h": 113, "pic": "dfm_frmtourpassword_imgbg1", "stretch": true}');
    pas.TourPassword_u.frmTourPassword.edtTourPassword = pas["Vcl.StdCtrls"].TEdit.$create("Create$1",[pas.TourPassword_u.frmTourPassword]);
    pas.TourPassword_u.frmTourPassword.edtTourPassword.FName = "edtTourPassword";
    $mod.Place(pas.TourPassword_u.frmTourPassword.edtTourPassword.H,pas.TourPassword_u.frmTourPassword.H,'{"x": 16, "y": 15, "w": 185, "h": 26, "maxLength": 25, "textHint": "Password", "fontPx": 16, "fontName": "Arial", "fontColor": 0, "bold": false, "underline": false}');
    pas.TourPassword_u.frmTourPassword.edtTourPassword.OnChange = rtl.createCallback(pas.TourPassword_u.frmTourPassword,"edtTourPasswordChange");
    pas.TourPassword_u.frmTourPassword.btnTourAddPass = pas["Vcl.StdCtrls"].TButton.$create("Create$1",[pas.TourPassword_u.frmTourPassword]);
    pas.TourPassword_u.frmTourPassword.btnTourAddPass.FName = "btnTourAddPass";
    $mod.Place(pas.TourPassword_u.frmTourPassword.btnTourAddPass.H,pas.TourPassword_u.frmTourPassword.H,'{"x": 50, "y": 51, "w": 119, "h": 25, "text": "Add Password", "fontPx": 16, "fontName": "Arial", "fontColor": 0, "bold": true, "underline": false}');
    pas.TourPassword_u.frmTourPassword.btnTourAddPass.OnClick = rtl.createCallback(pas.TourPassword_u.frmTourPassword,"btnTourAddPassClick");
    pas.TourPassword_u.frmTourPassword.btnTourNopasss = pas["Vcl.StdCtrls"].TButton.$create("Create$1",[pas.TourPassword_u.frmTourPassword]);
    pas.TourPassword_u.frmTourPassword.btnTourNopasss.FName = "btnTourNopasss";
    $mod.Place(pas.TourPassword_u.frmTourPassword.btnTourNopasss.H,pas.TourPassword_u.frmTourPassword.H,'{"x": 50, "y": 85, "w": 119, "h": 25, "text": "No Password", "fontPx": 16, "fontName": "Arial", "fontColor": 0, "bold": true, "underline": false}');
    pas.TourPassword_u.frmTourPassword.btnTourNopasss.OnClick = rtl.createCallback(pas.TourPassword_u.frmTourPassword,"btnTourNopasssClick");
    pas.TournamentSort_u.frmTournamentSort = pas.TournamentSort_u.TfrmTournamentSort.$create("Create$1",[null]);
    pas.TournamentSort_u.frmTournamentSort.FName = "frmTournamentSort";
    $mod.Init(pas.TournamentSort_u.frmTournamentSort.H,'{"w": 313, "h": 210, "text": "frmTournamentSort", "color": 15790320, "fontPx": 11, "fontName": "Tahoma"}');
    pas.TournamentSort_u.frmTournamentSort.rgpTournamentType = pas["Vcl.ExtCtrls"].TRadioGroup.$create("Create$1",[pas.TournamentSort_u.frmTournamentSort]);
    pas.TournamentSort_u.frmTournamentSort.rgpTournamentType.FName = "rgpTournamentType";
    $mod.Place(pas.TournamentSort_u.frmTournamentSort.rgpTournamentType.H,pas.TournamentSort_u.frmTournamentSort.H,'{"x": 0, "y": 79, "w": 143, "h": 83, "items": ["Start Date", "Name", "PlayerCount(%)"], "itemIndex": 0, "text": "Sort By", "fontPx": 16, "fontName": "Arial", "fontColor": 8388608, "bold": false, "unde' + 'rline": false}');
    pas.TournamentSort_u.frmTournamentSort.rgpTournamentAscDesc = pas["Vcl.ExtCtrls"].TRadioGroup.$create("Create$1",[pas.TournamentSort_u.frmTournamentSort]);
    pas.TournamentSort_u.frmTournamentSort.rgpTournamentAscDesc.FName = "rgpTournamentAscDesc";
    $mod.Place(pas.TournamentSort_u.frmTournamentSort.rgpTournamentAscDesc.H,pas.TournamentSort_u.frmTournamentSort.H,'{"x": 143, "y": 96, "w": 170, "h": 66, "items": ["Ascending", "Descending"], "itemIndex": 0, "text": "Ascending/descending:", "fontPx": 16, "fontName": "Arial", "fontColor": 0, "bold": false, "underli' + 'ne": false}');
    pas.TournamentSort_u.frmTournamentSort.rgpTournamentPublic = pas["Vcl.ExtCtrls"].TRadioGroup.$create("Create$1",[pas.TournamentSort_u.frmTournamentSort]);
    pas.TournamentSort_u.frmTournamentSort.rgpTournamentPublic.FName = "rgpTournamentPublic";
    $mod.Place(pas.TournamentSort_u.frmTournamentSort.rgpTournamentPublic.H,pas.TournamentSort_u.frmTournamentSort.H,'{"x": 0, "y": 0, "w": 313, "h": 81, "hint": "Tournaments with passwords", "showHint": true, "items": ["Neither", "Public (Without Passwords)", "Private (With Passwords)"], "itemIndex": 0, "text": "Sho' + 'w Public vs Private Tournaments First", "fontPx": 16, "fontName": "Arial", "fontColor": 0, "bold": false, "underline": false}');
    pas.TournamentSort_u.frmTournamentSort.btnSort = pas["Vcl.StdCtrls"].TButton.$create("Create$1",[pas.TournamentSort_u.frmTournamentSort]);
    pas.TournamentSort_u.frmTournamentSort.btnSort.FName = "btnSort";
    $mod.Place(pas.TournamentSort_u.frmTournamentSort.btnSort.H,pas.TournamentSort_u.frmTournamentSort.H,'{"x": 0, "y": 168, "w": 313, "h": 41, "text": "Sort", "fontPx": 37, "fontName": "Arial", "fontColor": 0, "bold": true, "underline": false}');
    pas.TournamentSort_u.frmTournamentSort.btnSort.OnClick = rtl.createCallback(pas.TournamentSort_u.frmTournamentSort,"btnSortClick");
    pas.AboutPage_u.frmaboutpage = pas.AboutPage_u.Tfrmaboutpage.$create("Create$1",[null]);
    pas.AboutPage_u.frmaboutpage.FName = "frmaboutpage";
    $mod.Init(pas.AboutPage_u.frmaboutpage.H,'{"w": 426, "h": 298, "text": "frmaboutpage", "color": 15790320, "fontPx": 12, "fontName": "Segoe UI"}');
    pas.AboutPage_u.frmaboutpage.imgBG1 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.AboutPage_u.frmaboutpage]);
    pas.AboutPage_u.frmaboutpage.imgBG1.FName = "imgBG1";
    $mod.Place(pas.AboutPage_u.frmaboutpage.imgBG1.H,pas.AboutPage_u.frmaboutpage.H,'{"x": 0, "y": 0, "w": 425, "h": 296, "pic": "dfm_frmaboutpage_imgbg1", "stretch": true}');
    pas.AboutPage_u.frmaboutpage.imgBack1 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.AboutPage_u.frmaboutpage]);
    pas.AboutPage_u.frmaboutpage.imgBack1.FName = "imgBack1";
    $mod.Place(pas.AboutPage_u.frmaboutpage.imgBack1.H,pas.AboutPage_u.frmaboutpage.H,'{"x": 3, "y": 3, "w": 62, "h": 30, "pic": "dfm_frmaboutpage_imgback1", "stretch": true, "proportional": true}');
    pas.AboutPage_u.frmaboutpage.imgBack1.OnClick = rtl.createCallback(pas.AboutPage_u.frmaboutpage,"imgBack1Click");
    pas.AboutPage_u.frmaboutpage.lblAboutPage = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.AboutPage_u.frmaboutpage]);
    pas.AboutPage_u.frmaboutpage.lblAboutPage.FName = "lblAboutPage";
    $mod.Place(pas.AboutPage_u.frmaboutpage.lblAboutPage.H,pas.AboutPage_u.frmaboutpage.H,'{"x": 128, "y": 34, "w": 159, "h": 34, "text": "About page", "fontPx": 29, "fontName": "Arial", "fontColor": 65535, "bold": true, "underline": false}');
    pas.AboutPage_u.frmaboutpage.lblAbout = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.AboutPage_u.frmaboutpage]);
    pas.AboutPage_u.frmaboutpage.lblAbout.FName = "lblAbout";
    $mod.Place(pas.AboutPage_u.frmaboutpage.lblAbout.H,pas.AboutPage_u.frmaboutpage.H,'{"x": 39, "y": 88, "w": 330, "h": 153, "wrap": true, "autosize": false, "text": "", "fontPx": 20, "fontName": "Arial", "fontColor": 16777215, "bold": false, "underline": false, "center": true}');
    pas.ContactUs_u.frmContactUs = pas.ContactUs_u.TfrmContactUs.$create("Create$1",[null]);
    pas.ContactUs_u.frmContactUs.FName = "frmContactUs";
    $mod.Init(pas.ContactUs_u.frmContactUs.H,'{"w": 268, "h": 205, "text": "frmContactUs", "color": 15790320, "fontPx": 12, "fontName": "Segoe UI"}');
    pas.ContactUs_u.frmContactUs.imgBG1 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.ContactUs_u.frmContactUs]);
    pas.ContactUs_u.frmContactUs.imgBG1.FName = "imgBG1";
    $mod.Place(pas.ContactUs_u.frmContactUs.imgBG1.H,pas.ContactUs_u.frmContactUs.H,'{"x": 0, "y": 0, "w": 265, "h": 201, "pic": "dfm_frmcontactus_imgbg1", "stretch": true}');
    pas.ContactUs_u.frmContactUs.imgBack1 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.ContactUs_u.frmContactUs]);
    pas.ContactUs_u.frmContactUs.imgBack1.FName = "imgBack1";
    $mod.Place(pas.ContactUs_u.frmContactUs.imgBack1.H,pas.ContactUs_u.frmContactUs.H,'{"x": 3, "y": 3, "w": 62, "h": 25, "pic": "dfm_frmcontactus_imgback1", "stretch": true, "proportional": true}');
    pas.ContactUs_u.frmContactUs.imgBack1.OnClick = rtl.createCallback(pas.ContactUs_u.frmContactUs,"imgBack1Click");
    pas.ContactUs_u.frmContactUs.lblPhone = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.ContactUs_u.frmContactUs]);
    pas.ContactUs_u.frmContactUs.lblPhone.FName = "lblPhone";
    $mod.Place(pas.ContactUs_u.frmContactUs.lblPhone.H,pas.ContactUs_u.frmContactUs.H,'{"x": 22, "y": 133, "w": 221, "h": 19, "text": "Phone number: 000 000 0000", "fontPx": 16, "fontName": "Arial", "fontColor": 12632256, "bold": true, "underline": false}');
    pas.ContactUs_u.frmContactUs.lblContact = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.ContactUs_u.frmContactUs]);
    pas.ContactUs_u.frmContactUs.lblContact.FName = "lblContact";
    $mod.Place(pas.ContactUs_u.frmContactUs.lblContact.H,pas.ContactUs_u.frmContactUs.H,'{"x": 50, "y": 34, "w": 163, "h": 33, "text": "Contact Info:", "fontPx": 29, "fontName": "Arial", "fontColor": 65535, "bold": false, "underline": false}');
    pas.ContactUs_u.frmContactUs.lblEmail = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.ContactUs_u.frmContactUs]);
    pas.ContactUs_u.frmContactUs.lblEmail.FName = "lblEmail";
    $mod.Place(pas.ContactUs_u.frmContactUs.lblEmail.H,pas.ContactUs_u.frmContactUs.H,'{"x": 8, "y": 152, "w": 250, "h": 19, "text": "Email: devon@example.com", "fontPx": 16, "fontName": "Arial", "fontColor": 12632256, "bold": true, "underline": false}');
    pas.Pat_u.frmmain.DataSource1.DataSet = pas.Pat_u.frmmain.ADOMain;
    pas.Pat_u.frmmain.dbgrd1.SetSource(pas.Pat_u.frmmain.DataSource1);
    pas.Pat_u.frmmain.dbgrdTDB.SetSource(pas.Pat_u.frmmain.DataSource1);
  };
  $mod.$main = function () {
    $mod.Build();
    window.MAIN = pas['Pat_u'].frmmain;
  };
});
