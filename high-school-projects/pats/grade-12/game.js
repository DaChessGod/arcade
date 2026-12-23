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
      return VCL.lines(this.H)[i] || '';
      return Result;
    };
    this.SetLine = function (i, v) {
      VCL.setLine(this.H, i, v);
    };
    this.SetText = function (v) {
      VCL.setLines(this.H, v);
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
  this.TFloatFormat = {"0": "ffGeneral", ffGeneral: 0, "1": "ffExponent", ffExponent: 1, "2": "ffFixed", ffFixed: 2, "3": "ffNumber", ffNumber: 3, "4": "ffCurrency", ffCurrency: 4};
  rtl.recNewT(this,"TPoint",function () {
    this.$eq = function (b) {
      return true;
    };
    this.$assign = function (s) {
      return this;
    };
  });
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
  this.DeleteFile = function (n) {
    var Result = false;
    return FS.remove(n);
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
  this.Date = function () {
    var Result = 0.0;
    return VCL.today();
    return Result;
  };
  this.QuotedStr = function (s) {
    var Result = "";
    return "'" + s.replaceAll("'", "''") + "'";
    return Result;
  };
  this.FloatToStrF = function (v, fmt, precision, digits) {
    var Result = "";
    if (fmt === 4) return 'R' + v.toFixed(digits); if (fmt === 0) return String(+v.toPrecision(precision)); return v.toFixed(digits);
    return Result;
  };
});
rtl.module("Vcl.Graphics",["System"],function () {
  "use strict";
  var $mod = this;
  this.clRed = 0xFF;
  this.clGreen = 0x8000;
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
  });
});
rtl.module("Vcl.Controls",["System","System.Classes","System.SysUtils","Vcl.Graphics"],function () {
  "use strict";
  var $mod = this;
  rtl.createClass(this,"TControl",pas["System.Classes"].TComponent,function () {
    this.$init = function () {
      pas["System.Classes"].TComponent.$init.call(this);
      this.Font = null;
      this.OnClick = null;
      this.OnMouseEnter = null;
      this.OnMouseLeave = null;
      this.OnKeyDown = null;
      this.OnKeyPress = null;
    };
    this.$final = function () {
      this.Font = undefined;
      this.OnClick = undefined;
      this.OnMouseEnter = undefined;
      this.OnMouseLeave = undefined;
      this.OnKeyDown = undefined;
      this.OnKeyPress = undefined;
      pas["System.Classes"].TComponent.$final.call(this);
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
    this.GetVisible = function () {
      var Result = false;
      Result = this.GetB("visible");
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
    this.Refresh = function () {
    };
    this.SetFocus = function () {
      VCL.focus(this.H);
    };
    this.Click = async function () {
      if (this.OnClick != null) (await this.OnClick(this));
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
    this.GetP = function () {
      var Result = 0;
      return this.H.el.scrollTop;
      return Result;
    };
    this.SetP = function (v) {
      this.H.el.scrollTop = v;
    };
  });
  rtl.createClass(this,"TScrollBox",pas["Vcl.Controls"].TControl,function () {
    this.$init = function () {
      pas["Vcl.Controls"].TControl.$init.call(this);
      this.VertScrollBar = null;
      this.OnMouseWheelDown = null;
      this.OnMouseWheelUp = null;
    };
    this.$final = function () {
      this.VertScrollBar = undefined;
      this.OnMouseWheelDown = undefined;
      this.OnMouseWheelUp = undefined;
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
      this.OnShow = null;
      this.OnClose = null;
      this.Constraints = null;
    };
    this.$final = function () {
      this.OnActivate = undefined;
      this.OnShow = undefined;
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
      this.FEnabled = v;
      const self = this; clearInterval(this.tm); if (v) this.tm = setInterval(() => { if (self.OnTimer) self.OnTimer(self); }, self.Interval || 1000);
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
    this.GetPasswordChar = function () {
      var Result = "\x00";
      return this.H.input.type === 'password' ? '*' : '\0';
      return Result;
    };
    this.SetSelStart = function (v) {
      VCL.caret(this.H, v);
    };
    this.GetSelStart = function () {
      var Result = 0;
      return this.H.input.selectionStart === null ? this.H.input.value.length : this.H.input.selectionStart;
      return Result;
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
  this.TComboBoxStyle = {"0": "csDropDown", csDropDown: 0, "1": "csSimple", csSimple: 1, "2": "csDropDownList", csDropDownList: 2};
  rtl.createClass(this,"TComboBox",pas["Vcl.Controls"].TControl,function () {
    this.$init = function () {
      pas["Vcl.Controls"].TControl.$init.call(this);
      this.Items = null;
      this.OnChange = null;
      this.Style = 0;
    };
    this.$final = function () {
      this.Items = undefined;
      this.OnChange = undefined;
      pas["Vcl.Controls"].TControl.$final.call(this);
    };
    this.GetIdx = function () {
      var Result = 0;
      return this.H.input.selectedIndex;
      return Result;
    };
    this.SetIdx = function (v) {
      this.H.input.selectedIndex = v; if (this.H.ph) this.H.ph.textContent = '';
    };
    this.GetText = function () {
      var Result = "";
      var s = this.H.input; return s.selectedIndex < 0 ? (this.H.ph ? this.H.ph.textContent : '') : s.options[s.selectedIndex].text;
      return Result;
    };
    this.SetText = function (v) {
      VCL.comboText(this.H, v);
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
  rtl.createClass(this,"TCheckBox",pas["Vcl.Controls"].TControl,function () {
    this.GetC = function () {
      var Result = false;
      return this.H.input.checked;
      return Result;
    };
    this.SetC = function (v) {
      this.H.input.checked = v;
    };
    this.Kind = function () {
      var Result = "";
      Result = "check";
      return Result;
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
    this.$init = function () {
      pas["Vcl.Controls"].TControl.$init.call(this);
      this.OnExit = null;
    };
    this.$final = function () {
      this.OnExit = undefined;
      pas["Vcl.Controls"].TControl.$final.call(this);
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
      this.OnChange = null;
    };
    this.$final = function () {
      this.FPage = undefined;
      this.OnChange = undefined;
      pas["Vcl.Controls"].TControl.$final.call(this);
    };
    this.SetActivePage = function (v) {
      var old = null;
      old = this.FPage;
      this.FPage = v;
      VCL.page(this.H, v.H);
      if ((old !== null) && (old !== v) && (old.OnExit != null)) old.OnExit(old);
    };
    this.Kind = function () {
      var Result = "";
      Result = "pages";
      return Result;
    };
  });
  rtl.createClass(this,"TProgressBar",pas["Vcl.Controls"].TControl,function () {
    this.SetPos = function (v) {
      VCL.set(this.H, 'position', v);
    };
    this.Kind = function () {
      var Result = "";
      Result = "progress";
      return Result;
    };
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
    this.$init = function () {
      pas["Vcl.Controls"].TControl.$init.call(this);
      this.OnChange = null;
    };
    this.$final = function () {
      this.OnChange = undefined;
      pas["Vcl.Controls"].TControl.$final.call(this);
    };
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
  rtl.createClass(this,"TDataSet",pas["System.Classes"].TComponent,function () {
    this.GetEof = function () {
      var Result = false;
      return this.D.eof;
      return Result;
    };
    this.SetActive = function (v) {
      DB.setActive(this.D, v);
    };
    this.GetCount = function () {
      var Result = 0;
      return DB.count(this.D);
      return Result;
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
    this.Edit = function () {
      DB.edit(this.D);
    };
    this.Append = function () {
      DB.append(this.D);
    };
    this.Insert = function () {
      DB.append(this.D);
    };
    this.Post = function () {
      DB.post(this.D);
    };
    this.Delete = function () {
      DB.remove(this.D);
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
  rtl.createClass(this,"TADOQuery",pas["Data.DB"].TDataSet,function () {
    this.$init = function () {
      pas["Data.DB"].TDataSet.$init.call(this);
      this.SQL = null;
    };
    this.$final = function () {
      this.SQL = undefined;
      pas["Data.DB"].TDataSet.$final.call(this);
    };
    this.Create$1 = function (AOwner) {
      pas["Data.DB"].TDataSet.Create$1.call(this,AOwner);
      this.SQL = pas["System.Classes"].TStrings.$create("Create");
      this.SQL.H = {kind: 'strings', items: []}; this.D.sql = this.SQL.H;
      return this;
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
rtl.module("Reviews_u",["System","Winapi.Windows","System.SysUtils","System.Variants","System.Classes","Vcl.Graphics","Vcl.Controls","Vcl.Forms","Vcl.Dialogs","Vcl.StdCtrls","Vcl.ExtCtrls"],function () {
  "use strict";
  var $mod = this;
  rtl.createClass(this,"TfrmReviews",pas["Vcl.Forms"].TForm,function () {
    this.$init = function () {
      pas["Vcl.Forms"].TForm.$init.call(this);
      this.pnlReview1 = null;
      this.btnReviewNext = null;
      this.memReview1 = null;
      this.lblReviewUser1 = null;
      this.imgReviewScore1 = null;
      this.pnlReview2 = null;
      this.lblReviewUser2 = null;
      this.imgReviewScore2 = null;
      this.memReview2 = null;
      this.pnlReview3 = null;
      this.lblReviewUser3 = null;
      this.imgReviewScore3 = null;
      this.memReview3 = null;
      this.btnReviewsPrevious = null;
    };
    this.$final = function () {
      this.pnlReview1 = undefined;
      this.btnReviewNext = undefined;
      this.memReview1 = undefined;
      this.lblReviewUser1 = undefined;
      this.imgReviewScore1 = undefined;
      this.pnlReview2 = undefined;
      this.lblReviewUser2 = undefined;
      this.imgReviewScore2 = undefined;
      this.memReview2 = undefined;
      this.pnlReview3 = undefined;
      this.lblReviewUser3 = undefined;
      this.imgReviewScore3 = undefined;
      this.memReview3 = undefined;
      this.btnReviewsPrevious = undefined;
      pas["Vcl.Forms"].TForm.$final.call(this);
    };
    this.FormActivate = async function (Sender) {
      this.StoreReviews();
      $mod.iPosition = 1;
      if ($mod.bHasReviews === true) {
        this.Displayreviews($mod.iPosition)}
       else {
        this.memReview1.Lines.Clear();
        this.memReview2.Lines.Clear();
        this.memReview3.Lines.Clear();
        this.lblReviewUser1.SetCaption("");
        this.lblReviewUser2.SetCaption("");
        this.lblReviewUser3.SetCaption("");
        this.imgReviewScore1.FPicture.LoadFromFile("0stars.png");
        this.imgReviewScore2.FPicture.LoadFromFile("0stars.png");
        this.imgReviewScore3.FPicture.LoadFromFile("0stars.png");
        (await pas["Vcl.Dialogs"].ShowMessage("No reviews"));
      };
    };
    this.btnReviewNextClick = function (Sender) {
      if ($mod.iPosition < ($mod.ireviewamount - 3)) {
        $mod.iPosition += 1;
        this.Displayreviews($mod.iPosition);
      };
    };
    this.btnReviewsPreviousClick = function (Sender) {
      if (($mod.iPosition - 1) > 0) {
        $mod.iPosition -= 1;
        this.Displayreviews($mod.iPosition);
      };
    };
    this.StoreReviews = function () {
      var sproduct = "";
      var tf = null;
      var icount = 0;
      var ipos = 0;
      var sline = "";
      var sUserID = "";
      sproduct = pas.PAT_u.sCurrentProductID;
      pas.PAT_u.frmMain.SwitchToUsers();
      if (!pas["System.SysUtils"].FileExists("ProductReviews\\" + sproduct + ".txt")) {
        $mod.bHasReviews = false;
        return;
      };
      icount = 1;
      pas["System.SysUtils"].AssignFile({get: function () {
          return tf;
        }, set: function (v) {
          tf = v;
        }},"ProductReviews\\" + sproduct + ".txt");
      pas["System.SysUtils"].Reset(tf);
      while (!pas["System.SysUtils"].Eof(tf)) {
        pas["System.SysUtils"].Readln(tf,{get: function () {
            return sline;
          }, set: function (v) {
            sline = v;
          }});
        ipos = pas.System.Pos("^",sline);
        $mod.arrReviewsScore[icount - 1] = pas.System.Copy(sline,1,ipos - 1);
        pas.System.Delete({get: function () {
            return sline;
          }, set: function (v) {
            sline = v;
          }},1,ipos);
        ipos = pas.System.Pos("^",sline);
        $mod.arrReviews[icount - 1] = pas.System.Copy(sline,1,ipos - 1);
        pas.System.Delete({get: function () {
            return sline;
          }, set: function (v) {
            sline = v;
          }},1,ipos);
        sUserID = sline;
        pas.PAT_u.frmMain.adoMain.First();
        while (!pas.PAT_u.frmMain.adoMain.GetEof()) {
          if (sUserID === pas.PAT_u.frmMain.adoMain.GetStr("UserID")) {
            $mod.arrReviewsUsers[icount - 1] = pas.PAT_u.frmMain.adoMain.GetStr("Username");
            pas.PAT_u.frmMain.adoMain.Next();
          } else pas.PAT_u.frmMain.adoMain.Next();
        };
        icount += 1;
      };
      $mod.bHasReviews = true;
      pas["System.SysUtils"].CloseFile(tf);
      $mod.ireviewamount = icount - 1;
    };
    this.Displayreviews = function (iPosition) {
      this.memReview1.Lines.Clear();
      this.memReview2.Lines.Clear();
      this.memReview3.Lines.Clear();
      if ($mod.ireviewamount === 0) {
        this.lblReviewUser1.SetCaption("");
        this.lblReviewUser2.SetCaption("");
        this.lblReviewUser3.SetCaption("");
        this.imgReviewScore1.FPicture.LoadFromFile("0stars.png");
        this.imgReviewScore2.FPicture.LoadFromFile("0stars.png");
        this.imgReviewScore3.FPicture.LoadFromFile("0stars.png");
        this.memReview1.Lines.Add("No review");
        this.memReview2.Lines.Add("No review");
        this.memReview3.Lines.Add("No review");
        return;
      };
      if ($mod.ireviewamount === 1) {
        this.memReview1.Lines.Add($mod.arrReviews[iPosition - 1]);
        this.lblReviewUser1.SetCaption("By " + $mod.arrReviewsUsers[iPosition - 1]);
        this.imgReviewScore1.FPicture.LoadFromFile($mod.arrReviewsScore[iPosition - 1] + "Stars.png");
        this.lblReviewUser2.SetCaption("<No more reviews>");
        this.lblReviewUser3.SetCaption("<No more reviews>");
        this.imgReviewScore2.FPicture.LoadFromFile("0stars.png");
        this.imgReviewScore3.FPicture.LoadFromFile("0stars.png");
        this.memReview2.Lines.Add("No review");
        this.memReview3.Lines.Add("No review");
        return;
      };
      if ($mod.ireviewamount === 2) {
        this.memReview1.Lines.Add($mod.arrReviews[iPosition - 1]);
        this.lblReviewUser1.SetCaption("By " + $mod.arrReviewsUsers[iPosition - 1]);
        this.imgReviewScore1.FPicture.LoadFromFile($mod.arrReviewsScore[iPosition - 1] + "Stars.png");
        this.memReview2.Lines.Add($mod.arrReviews[(iPosition + 1) - 1]);
        this.lblReviewUser2.SetCaption("By " + $mod.arrReviewsUsers[(iPosition + 1) - 1]);
        this.imgReviewScore2.FPicture.LoadFromFile($mod.arrReviewsScore[(iPosition + 1) - 1] + "Stars.png");
        this.lblReviewUser3.SetCaption("<No more reviews>");
        this.imgReviewScore3.FPicture.LoadFromFile("0stars.png");
        this.memReview3.Lines.Add("No review");
        return;
      };
      this.memReview1.Lines.Add($mod.arrReviews[iPosition - 1]);
      this.lblReviewUser1.SetCaption("By " + $mod.arrReviewsUsers[iPosition - 1]);
      this.imgReviewScore1.FPicture.LoadFromFile($mod.arrReviewsScore[iPosition - 1] + "Stars.png");
      this.memReview2.Lines.Add($mod.arrReviews[(iPosition + 1) - 1]);
      this.lblReviewUser2.SetCaption("By " + $mod.arrReviewsUsers[(iPosition + 1) - 1]);
      this.imgReviewScore2.FPicture.LoadFromFile($mod.arrReviewsScore[(iPosition + 1) - 1] + "Stars.png");
      this.memReview3.Lines.Add($mod.arrReviews[(iPosition + 2) - 1]);
      this.lblReviewUser3.SetCaption("By " + $mod.arrReviewsUsers[(iPosition + 2) - 1]);
      this.imgReviewScore3.FPicture.LoadFromFile($mod.arrReviewsScore[(iPosition + 2) - 1] + "Stars.png");
    };
  });
  this.frmReviews = null;
  this.arrReviews = rtl.arraySetLength(null,"",500);
  this.arrReviewsUsers = rtl.arraySetLength(null,"",500);
  this.arrReviewsScore = rtl.arraySetLength(null,"",500);
  this.bHasReviews = false;
  this.iPosition = 0;
  this.ireviewamount = 0;
},["PAT_u"]);
rtl.module("ReviewProducts_u",["System","Winapi.Windows","System.SysUtils","System.Variants","System.Classes","Vcl.Graphics","Vcl.Controls","Vcl.Forms","Vcl.Dialogs","Vcl.StdCtrls","Vcl.ExtCtrls"],function () {
  "use strict";
  var $mod = this;
  rtl.createClass(this,"TfrmReviewProduct",pas["Vcl.Forms"].TForm,function () {
    this.$init = function () {
      pas["Vcl.Forms"].TForm.$init.call(this);
      this.lblReviewsName = null;
      this.imgReviewScore = null;
      this.imgReview1Star = null;
      this.imgReview2Star = null;
      this.imgReview3Star = null;
      this.imgReview4Star = null;
      this.imgReview5Star = null;
      this.lblWriteReview = null;
      this.btnPublishreview = null;
      this.lblReviewScore = null;
      this.memReview = null;
      this.iScore = 0;
    };
    this.$final = function () {
      this.lblReviewsName = undefined;
      this.imgReviewScore = undefined;
      this.imgReview1Star = undefined;
      this.imgReview2Star = undefined;
      this.imgReview3Star = undefined;
      this.imgReview4Star = undefined;
      this.imgReview5Star = undefined;
      this.lblWriteReview = undefined;
      this.btnPublishreview = undefined;
      this.lblReviewScore = undefined;
      this.memReview = undefined;
      pas["Vcl.Forms"].TForm.$final.call(this);
    };
    this.imgReview5StarMouseEnter = function (Sender) {
      this.imgReviewScore.FPicture.LoadFromFile("5Stars.png");
      this.lblReviewScore.SetCaption("5 stars");
    };
    this.imgReview4StarMouseEnter = function (Sender) {
      this.imgReviewScore.FPicture.LoadFromFile("4Stars.png");
      this.lblReviewScore.SetCaption("4 stars");
    };
    this.imgReview3StarMouseEnter = function (Sender) {
      this.imgReviewScore.FPicture.LoadFromFile("3Stars.png");
      this.lblReviewScore.SetCaption("3 stars");
    };
    this.imgReview2StarMouseEnter = function (Sender) {
      this.imgReviewScore.FPicture.LoadFromFile("2Stars.png");
      this.lblReviewScore.SetCaption("2 stars");
    };
    this.imgReview1StarMouseEnter = function (Sender) {
      this.imgReviewScore.FPicture.LoadFromFile("1Stars.png");
      this.lblReviewScore.SetCaption("1 star");
    };
    this.FormActivate = function (Sender) {
      this.iScore = 0;
      this.imgReviewScore.FPicture.LoadFromFile("0stars.png");
      this.lblReviewScore.SetCaption("Choose rating");
      this.memReview.Lines.Clear();
    };
    this.imgReviewScoreMouseLeave = function (Sender) {
      this.imgReviewScore.FPicture.LoadFromFile(pas["System.SysUtils"].IntToStr(this.iScore) + "Stars.png");
      if (this.iScore === 0) {
        this.lblReviewScore.SetCaption("Choose rating")}
       else this.lblReviewScore.SetCaption(pas["System.SysUtils"].IntToStr(this.iScore) + " stars");
    };
    this.imgReview1StarClick = function (Sender) {
      this.iScore = 1;
    };
    this.imgReview2StarClick = function (Sender) {
      this.iScore = 2;
    };
    this.imgReview3StarClick = function (Sender) {
      this.iScore = 3;
    };
    this.imgReview4StarClick = function (Sender) {
      this.iScore = 4;
    };
    this.imgReview5StarClick = function (Sender) {
      this.iScore = 5;
    };
    this.btnPublishreviewClick = async function (Sender) {
      var sReview = "";
      var i = 0;
      var tf = null;
      var iresponse = 0;
      var arrReviews = rtl.arraySetLength(null,"",1000);
      var bAlreadyReviewed = false;
      var slyn = "";
      var iPos = 0;
      var icount = 0;
      if (this.iScore === 0) {
        (await pas["Vcl.Dialogs"].ShowMessage("Choose a review rating between 1 and 5"));
        return;
      };
      iresponse = (await pas["Vcl.Dialogs"].MessageDlg("Are you sure you want to publish your review?",pas["Vcl.Dialogs"].TMsgDlgType.mtConfirmation,rtl.createSet(pas["Vcl.Dialogs"].TMsgDlgBtn.mbYes,pas["Vcl.Dialogs"].TMsgDlgBtn.mbNo),0));
      if (iresponse === 6) {
        if (pas["System.SysUtils"].FileExists("ProductReviews\\" + pas.PAT_u.sCurrentProductID + ".txt")) {
          pas["System.SysUtils"].AssignFile({get: function () {
              return tf;
            }, set: function (v) {
              tf = v;
            }},"ProductReviews\\" + pas.PAT_u.sCurrentProductID + ".txt");
          pas["System.SysUtils"].Reset(tf);
          bAlreadyReviewed = false;
          i = 0;
          while (!pas["System.SysUtils"].Eof(tf) && (bAlreadyReviewed === false)) {
            i += 1;
            pas["System.SysUtils"].Readln(tf,{get: function () {
                return slyn;
              }, set: function (v) {
                slyn = v;
              }});
            arrReviews[i - 1] = slyn;
            iPos = pas.System.Pos("^",slyn);
            pas.System.Delete({get: function () {
                return slyn;
              }, set: function (v) {
                slyn = v;
              }},1,iPos);
            iPos = pas.System.Pos("^",slyn);
            pas.System.Delete({get: function () {
                return slyn;
              }, set: function (v) {
                slyn = v;
              }},1,iPos);
            if (slyn === pas.PAT_u.sCurrentUserKey) {
              bAlreadyReviewed = true;
              arrReviews[i - 1] = "";
              i -= 1;
            };
          };
          icount = i;
          pas["System.SysUtils"].Rewrite(tf);
          for (var $l = 1, $end = icount; $l <= $end; $l++) {
            i = $l;
            pas["System.SysUtils"].Writeln(tf,arrReviews[i - 1]);
          };
          pas["System.SysUtils"].CloseFile(tf);
        };
        for (var $l1 = 1, $end1 = this.memReview.Lines.GetCount(); $l1 <= $end1; $l1++) {
          i = $l1;
          sReview = sReview + this.memReview.Lines.GetLine(i - 1);
        };
        pas["System.SysUtils"].AssignFile({get: function () {
            return tf;
          }, set: function (v) {
            tf = v;
          }},"ProductReviews\\" + pas.PAT_u.sCurrentProductID + ".txt");
        if (!pas["System.SysUtils"].FileExists("ProductReviews\\" + pas.PAT_u.sCurrentProductID + ".txt")) {
          pas["System.SysUtils"].Rewrite(tf);
        };
        pas["System.SysUtils"].Append(tf);
        pas["System.SysUtils"].Writeln(tf,pas["System.SysUtils"].IntToStr(this.iScore) + "^" + sReview + "^" + pas.PAT_u.sCurrentUserKey);
        pas["System.SysUtils"].CloseFile(tf);
        if (bAlreadyReviewed === false) {
          (await pas["Vcl.Dialogs"].ShowMessage("You have successfully published your review"))}
         else {
          (await pas["Vcl.Dialogs"].ShowMessage("Your previous review has been successfully edited"));
        };
        $mod.frmReviewProduct.Close();
      };
    };
    this.memReviewKeyPress = function (Sender, Key) {
    };
    this.FormShow = function (Sender) {
      var $with = pas.PAT_u.frmMain;
      $with.SwitchToProducts();
      $with.adoMain.First();
      while (!$with.adoMain.GetEof()) {
        if ($with.adoMain.GetStr("ProductID") === pas.PAT_u.sCurrentProductID) {
          $mod.frmReviewProduct.lblReviewsName.SetCaption($with.adoMain.GetStr("ItemName"));
          return;
        } else $with.adoMain.Next();
      };
    };
    this.FormMouseEnter = function (Sender) {
      this.imgReviewScore.FPicture.LoadFromFile(pas["System.SysUtils"].IntToStr(this.iScore) + "stars.png");
    };
  });
  this.frmReviewProduct = null;
},["PAT_u"]);
rtl.module("Encryption_u",["System","System.SysUtils","Vcl.Dialogs"],function () {
  "use strict";
  var $mod = this;
  rtl.createClass(this,"tEncryption",pas.System.TObject,function () {
    this.$init = function () {
      pas.System.TObject.$init.call(this);
      this.fText = "";
      this.fEncryptedText = "";
      this.fDecryptedText = "";
    };
    this.EncryptText = function () {
      var i = 0;
      var cNewChar = "\x00";
      var iCurrentOrd = 0;
      this.fEncryptedText = "";
      for (var $l = 1, $end = this.fText.length; $l <= $end; $l++) {
        i = $l;
        iCurrentOrd = this.fText.charCodeAt(i - 1);
        cNewChar = String.fromCharCode(iCurrentOrd + 1);
        this.fEncryptedText = this.fEncryptedText + cNewChar;
      };
    };
    this.DecryptText = function () {
      var i = 0;
      var cNewChar = "\x00";
      var iCurrentOrd = 0;
      this.fDecryptedText = "";
      for (var $l = 1, $end = this.fText.length; $l <= $end; $l++) {
        i = $l;
        iCurrentOrd = this.fText.charCodeAt(i - 1);
        cNewChar = String.fromCharCode(iCurrentOrd - 1);
        this.fDecryptedText = this.fDecryptedText + cNewChar;
      };
    };
    this.CreateEncryption = function () {
      this.fText = "";
      this.fEncryptedText = "";
      this.fDecryptedText = "";
      return this;
    };
    this.SetText = function (sText) {
      this.fText = sText;
    };
    this.GetEncryptedText = function () {
      var Result = "";
      this.EncryptText();
      Result = this.fEncryptedText;
      return Result;
    };
    this.GetDecryptedText = function () {
      var Result = "";
      this.DecryptText();
      Result = this.fDecryptedText;
      return Result;
    };
  });
});
rtl.module("EcoScoreCalculator_u",["System","Winapi.Windows","System.SysUtils","System.Variants","System.Classes","Vcl.Graphics","Vcl.Controls","Vcl.Forms","Vcl.Dialogs","Vcl.StdCtrls","Vcl.ExtCtrls"],function () {
  "use strict";
  var $mod = this;
  rtl.createClass(this,"TfrmEcoScoreCalculator",pas["Vcl.Forms"].TForm,function () {
    this.$init = function () {
      pas["Vcl.Forms"].TForm.$init.call(this);
      this.imgReviewScore = null;
      this.imgReview1Star = null;
      this.imgReview2Star = null;
      this.imgReview3Star = null;
      this.imgReview4Star = null;
      this.imgReview5Star = null;
      this.btn1 = null;
    };
    this.$final = function () {
      this.imgReviewScore = undefined;
      this.imgReview1Star = undefined;
      this.imgReview2Star = undefined;
      this.imgReview3Star = undefined;
      this.imgReview4Star = undefined;
      this.imgReview5Star = undefined;
      this.btn1 = undefined;
      pas["Vcl.Forms"].TForm.$final.call(this);
    };
    this.imgReview1StarClick = function (Sender) {
      $mod.iScore = 1;
    };
    this.imgReview2StarClick = function (Sender) {
      $mod.iScore = 2;
    };
    this.imgReview3StarClick = function (Sender) {
      $mod.iScore = 3;
    };
    this.imgReview4StarClick = function (Sender) {
      $mod.iScore = 4;
    };
    this.imgReview5StarClick = function (Sender) {
      $mod.iScore = 5;
    };
    this.FormActivate = function (Sender) {
      $mod.iScore = 0;
      this.imgReviewScore.FPicture.LoadFromFile("0Stars.png");
    };
    this.imgReview1StarMouseEnter = function (Sender) {
      this.imgReviewScore.FPicture.LoadFromFile("1stars.png");
    };
    this.imgReview2StarMouseEnter = function (Sender) {
      this.imgReviewScore.FPicture.LoadFromFile("2stars.png");
    };
    this.imgReview3StarMouseEnter = function (Sender) {
      this.imgReviewScore.FPicture.LoadFromFile("3stars.png");
    };
    this.imgReview4StarMouseEnter = function (Sender) {
      this.imgReviewScore.FPicture.LoadFromFile("4stars.png");
    };
    this.imgReview5StarMouseEnter = function (Sender) {
      this.imgReviewScore.FPicture.LoadFromFile("5stars.png");
    };
    this.imgReviewScoreMouseLeave = function (Sender) {
      this.imgReviewScore.FPicture.LoadFromFile(pas["System.SysUtils"].IntToStr($mod.iScore) + "Stars.png");
    };
    this.btn1Click = async function (Sender) {
      var bflag = false;
      if (~$mod.iScore in rtl.createSet(null,1,5)) {
        (await pas["Vcl.Dialogs"].ShowMessage("Please select a rating"));
        return;
      };
      bflag = false;
      var $with = pas.PAT_u.frmMain;
      $with.SwitchToProducts();
      $with.adoMain.First();
      while (!$with.adoMain.GetEof() && (bflag === false)) {
        if ($with.adoMain.GetStr("ProductID") === pas.PAT_u.sCurrentProductID) {
          bflag = true;
          $with.adoMain.Edit();
          $with.adoMain.SetValue("EcoValue",$mod.iScore);
          $with.adoMain.Post();
          (await pas["Vcl.Dialogs"].ShowMessage("The product has been seccessfully rated"));
          $mod.frmEcoScoreCalculator.Close();
        } else $with.adoMain.Next();
      };
    };
  });
  this.frmEcoScoreCalculator = null;
  this.iScore = 0;
},["PAT_u"]);
rtl.module("PAT_u",["System","Winapi.Windows","System.SysUtils","System.Variants","System.Classes","Vcl.Graphics","Vcl.Controls","Vcl.Forms","Vcl.Dialogs","Vcl.ExtCtrls","Vcl.ComCtrls","Vcl.StdCtrls","Vcl.Buttons","Vcl.Samples.Spin","Reviews_u","ReviewProducts_u","Encryption_u","EcoScoreCalculator_u","Data.DB","Vcl.DBGrids","Data.Win.ADODB","Vcl.ExtDlgs"],function () {
  "use strict";
  var $mod = this;
  rtl.createClass(this,"TfrmMain",pas["Vcl.Forms"].TForm,function () {
    this.$init = function () {
      pas["Vcl.Forms"].TForm.$init.call(this);
      this.pcMain = null;
      this.tsStartUp = null;
      this.tsLogin = null;
      this.imgBG1 = null;
      this.lblFSCaption1 = null;
      this.lblFSCaption2 = null;
      this.lblFSCaption3 = null;
      this.imgFSSignUp = null;
      this.imgFSLogin = null;
      this.lblFSLogin = null;
      this.lblFSSignUp = null;
      this.imgBG2 = null;
      this.lblLICaption = null;
      this.edtLIUsername = null;
      this.edtLIPassword = null;
      this.imgLILogin = null;
      this.lblLILogin = null;
      this.lblLINoAccount1 = null;
      this.lblLINoAccount2 = null;
      this.btnLIShowHide = null;
      this.tsSignUp = null;
      this.imgSUbg = null;
      this.lblSUCaption = null;
      this.edtSUUsername = null;
      this.edtSUFirstName = null;
      this.edtSUSurname = null;
      this.edtSUPassword = null;
      this.edtSUConfPassword = null;
      this.cbxSUGender = null;
      this.lblSUGender = null;
      this.chkSUAdminPass = null;
      this.edtSUAdminPass = null;
      this.imgSUSignUp = null;
      this.lblSUSignUp = null;
      this.tsWelcome = null;
      this.imgWCBG = null;
      this.lblWCUsername = null;
      this.imgWCShop = null;
      this.imgWCProducts = null;
      this.imgWCProfile = null;
      this.lblWCShop = null;
      this.lblWCProfile = null;
      this.lblWCProducts = null;
      this.lblSULogin2 = null;
      this.imgBack4 = null;
      this.lblWCBack = null;
      this.tsProfile = null;
      this.tsListProducts = null;
      this.edtSUPhoneNumber = null;
      this.tsShop = null;
      this.imgSBg = null;
      this.pnlSRecent = null;
      this.lblSShop = null;
      this.btnSAllProducts = null;
      this.imgSBack = null;
      this.imgBack7 = null;
      this.lblSAdmin = null;
      this.btnSRecentNext = null;
      this.lblSRecent = null;
      this.lblSDeliveries = null;
      this.lblSRViewall = null;
      this.lblSAViewall = null;
      this.lblSDViewall = null;
      this.imgLPbg = null;
      this.lblLPTitle = null;
      this.pnlLPProduct1 = null;
      this.lblLPPrice1 = null;
      this.btnLPView1 = null;
      this.btnLPWishlist1 = null;
      this.pnlLPProduct2 = null;
      this.imgLPLogo2 = null;
      this.lblLPPrice2 = null;
      this.btnLPView2 = null;
      this.btnLPWishlist2 = null;
      this.pnlLPProduct3 = null;
      this.imgLPLogo3 = null;
      this.lblLPPrice3 = null;
      this.btnLPView3 = null;
      this.btnLPWishlist3 = null;
      this.pnlLPProduct4 = null;
      this.imgLPLogo4 = null;
      this.lblLPPrice4 = null;
      this.btnLPView4 = null;
      this.btnLPWishlist4 = null;
      this.edtLPSearch = null;
      this.btnLPSearch = null;
      this.memLPDescription1 = null;
      this.memLPDescription2 = null;
      this.memLPDescription3 = null;
      this.memLPDescription4 = null;
      this.lblLPName1 = null;
      this.lblLPName2 = null;
      this.lblLPName3 = null;
      this.lblLPName4 = null;
      this.lblLPText1 = null;
      this.lblLPText2 = null;
      this.lblLPText3 = null;
      this.lblLPText4 = null;
      this.lblLPScore1 = null;
      this.lblLPScore2 = null;
      this.lblLPScore3 = null;
      this.lblLPScore4 = null;
      this.imgLPScore4 = null;
      this.imgLPScore3 = null;
      this.imgLPScore2 = null;
      this.pnlLPSpecifications = null;
      this.cbxLPCategory = null;
      this.btnLPDisplay = null;
      this.imgLPBack = null;
      this.btnLPFirst = null;
      this.btnLPPrior = null;
      this.btnLPNext = null;
      this.btnLPLast = null;
      this.lblLPNavigation = null;
      this.cbxLPSortBy = null;
      this.rgpLPSortType = null;
      this.tsViewProduct = null;
      this.imgVPBg = null;
      this.lblVPName = null;
      this.scrlbxVPInfo = null;
      this.pnlVPInfo = null;
      this.memVPDescription = null;
      this.lblVPSeller = null;
      this.lblVPDeliveryTime = null;
      this.lblVPStock = null;
      this.lblVPReview = null;
      this.imgVPReviewScore = null;
      this.pbVP1Stars = null;
      this.lblVP1Stars = null;
      this.pbVP5Stars = null;
      this.lblVP2Stars = null;
      this.pbVP3Stars = null;
      this.lblVP3Stars = null;
      this.pbVP4Stars = null;
      this.lblVP4Stars = null;
      this.pbVP2Stars = null;
      this.lblVP5Stars = null;
      this.lblVPAdmin = null;
      this.lblVPReviewScore = null;
      this.imgVPEcoScore = null;
      this.lblVPEcoScore = null;
      this.lblVPLocation = null;
      this.imgVPLogo = null;
      this.btnVPWriteReview = null;
      this.pnlVP2 = null;
      this.btnVPWishList = null;
      this.imgVPOrder = null;
      this.lblVPOrder = null;
      this.lblVPPrice = null;
      this.lblSULogin1 = null;
      this.imgSUBack = null;
      this.imgBack9 = null;
      this.btnLPAddToStore = null;
      this.tsAddToStore = null;
      this.btnSAddToStore = null;
      this.imgATSBG = null;
      this.imgATSProductLogo = null;
      this.edtATSProductName = null;
      this.sedATSDeliveryTime = null;
      this.lblATSDelivery = null;
      this.lblATSDays = null;
      this.edtATSLocation = null;
      this.lblATSDescription = null;
      this.memATSDescription = null;
      this.btnATSAddPicture = null;
      this.btnATSRemovePicture = null;
      this.imgATSAddProduct = null;
      this.lblATSAddProduct = null;
      this.imgATSBack = null;
      this.imgProfileBackground = null;
      this.lblPStatistic = null;
      this.cbxPStatistic = null;
      this.dbgrdPStatistics = null;
      this.dsMain = null;
      this.qryMain = null;
      this.imgPBack = null;
      this.dlgOPItemLogo = null;
      this.adoMain = null;
      this.btnSRecentPrevious = null;
      this.pnlSAdmin = null;
      this.btnSAdminNext = null;
      this.btnSAdminPrevious = null;
      this.pnlSDeliveries = null;
      this.btnSDeliveriesNext = null;
      this.btnSDeliveriesPrevious = null;
      this.btnSUShowHide = null;
      this.btnSUConfShowHide = null;
      this.btnVPReviews1 = null;
      this.pnlLPPriceRange = null;
      this.lblVPMorethan = null;
      this.sedLPLessThan = null;
      this.lblVPLessThan = null;
      this.sedLPMoreThan = null;
      this.tmrReEnabled = null;
      this.img1 = null;
      this.btnSRView1 = null;
      this.btnSRWishlist1 = null;
      this.imgSRLogo1 = null;
      this.lblSRPrice1 = null;
      this.btnSRView2 = null;
      this.btnSRWishlist2 = null;
      this.imgSRLogo2 = null;
      this.lblSRPrice2 = null;
      this.btnSRView3 = null;
      this.btnSRWishlist3 = null;
      this.imgSRLogo3 = null;
      this.lblSRPrice3 = null;
      this.btnSRView4 = null;
      this.btnSRWishlist4 = null;
      this.imgSRLogo4 = null;
      this.lblSRPrice4 = null;
      this.img2 = null;
      this.btnSAView1 = null;
      this.btnSAWishlist1 = null;
      this.imgSALogo1 = null;
      this.lblSAPrice1 = null;
      this.btnSAView2 = null;
      this.btnSAWishlist2 = null;
      this.imgSALogo2 = null;
      this.lblSAPrice2 = null;
      this.btnSAView3 = null;
      this.btnSAWishlist3 = null;
      this.imgSALogo3 = null;
      this.lblSAPrice3 = null;
      this.btnSAView4 = null;
      this.btnSAWishlist4 = null;
      this.imgSALogo4 = null;
      this.lblSAPrice4 = null;
      this.imgSALogo5 = null;
      this.btnSDView1 = null;
      this.btnSDWishlist1 = null;
      this.imgSDLogo1 = null;
      this.lblSDPrice1 = null;
      this.btnSDView2 = null;
      this.btnSDWishlist2 = null;
      this.imgSDLogo2 = null;
      this.lblSDPrice2 = null;
      this.btnSDView3 = null;
      this.btnSDWishlist3 = null;
      this.imgSDLogo3 = null;
      this.lblSDPrice3 = null;
      this.btnSDView4 = null;
      this.btnSDWishlist4 = null;
      this.imgSDLogo4 = null;
      this.lblSDPrice4 = null;
      this.imgLPLogo1 = null;
      this.imgLPScore1 = null;
      this.lblATSPrice1 = null;
      this.sedATSPrice = null;
      this.lblATSPrice2 = null;
      this.lblLPStock1 = null;
      this.lblLPStock2 = null;
      this.lblLPStock3 = null;
      this.lblLPStock4 = null;
      this.tsEditProduct = null;
      this.imgEPBg = null;
      this.pnlPBalance = null;
      this.lblPInfo1 = null;
      this.lblPInfo2 = null;
      this.sedPAddBalance = null;
      this.btnPAddPoints = null;
      this.lblPInfo3 = null;
      this.lblPCurrentBalance = null;
      this.lblPNewBalance = null;
      this.lblCurrentSellerID = null;
      this.imgPTransactions = null;
      this.lblPTransactions = null;
      this.tsTransactions = null;
      this.imgTransactionsBg = null;
      this.lblOrders = null;
      this.lblDeliveries = null;
      this.lblTransactions = null;
      this.btnOrdersDown = null;
      this.btnOrdersUp = null;
      this.btnDeliveriesUp = null;
      this.btnTransactionsUp = null;
      this.btnDeliveriesDown = null;
      this.btnTransactionsDown = null;
      this.pnlTTransaction1 = null;
      this.pnlTOrders1 = null;
      this.lblTTransactions = null;
      this.imgTOrdersLogo1 = null;
      this.lblTOrdersName1 = null;
      this.lblTOrdersPrice1 = null;
      this.lblTOrdersDate1 = null;
      this.lblTOrdersSeller1 = null;
      this.lblTOrdersPassword1 = null;
      this.pnlTDeliveries1 = null;
      this.lblTDeliveriesName1 = null;
      this.lblTDeliveriesPrice1 = null;
      this.lblTDeliveriesDate1 = null;
      this.lblTDeliveriesBuyer1 = null;
      this.edtDeliveriesPassword1 = null;
      this.btnDeliveriesConfirm1 = null;
      this.lblTTransactionOrdered1 = null;
      this.lblTTransactionBuyer1 = null;
      this.lblTTransactionSeller1 = null;
      this.lblTTransactionName1 = null;
      this.lblTTransactionsDelivered1 = null;
      this.lblTTransactionType1 = null;
      this.imgBack6 = null;
      this.pnlTOrders1None = null;
      this.pnlTDeliveries1None = null;
      this.pnlTTransactions1None = null;
      this.lblTDeliveriesContact1 = null;
      this.pnlTDeliveries2 = null;
      this.lblTDeliveriesName2 = null;
      this.lblTDeliveriesPrice2 = null;
      this.lblTDeliveriesDate2 = null;
      this.lblTDeliveriesBuyer2 = null;
      this.lblTDeliveriesContact2 = null;
      this.edtDeliveriesPassword2 = null;
      this.btnDeliveriesConfirm2 = null;
      this.pnlTDeliveries2None = null;
      this.pnlTDeliveries3 = null;
      this.lblTDeliveriesName3 = null;
      this.lblTDeliveriesPrice3 = null;
      this.lblTDeliveriesDate3 = null;
      this.lblTDeliveriesBuyer3 = null;
      this.lblTDeliveriesContact3 = null;
      this.edtDeliveriesPassword3 = null;
      this.btnDeliveriesConfirm3 = null;
      this.lblTTransactionPrice1 = null;
      this.pnlTTransaction2 = null;
      this.lblTTransactionOrdered2 = null;
      this.lblTTransactionBuyer2 = null;
      this.lblTTransactionSeller2 = null;
      this.lblTTransactionName2 = null;
      this.lblTTransactionsDelivered2 = null;
      this.lblTTransactionType2 = null;
      this.lblTTransactionPrice2 = null;
      this.pnlTTransactions2None = null;
      this.pnlTTransaction3 = null;
      this.lblTTransactionOrdered3 = null;
      this.lblTTransactionBuyer3 = null;
      this.lblTTransactionSeller3 = null;
      this.lblTTransactionName3 = null;
      this.lblTTransactionsDelivered3 = null;
      this.lblTTransactionType3 = null;
      this.lblTTransactionPrice3 = null;
      this.pnlTTransactions3None = null;
      this.btnTOrdersCancel1 = null;
      this.pnlTOrders2 = null;
      this.imgTOrdersLogo2 = null;
      this.lblTOrdersName2 = null;
      this.lblTOrdersPrice2 = null;
      this.lblTOrdersDate2 = null;
      this.lblTOrdersSeller2 = null;
      this.lblTOrdersPassword2 = null;
      this.pnlTOrders2None = null;
      this.btnTOrdersCancel2 = null;
      this.pnlTOrders3 = null;
      this.imgTOrdersLogo3 = null;
      this.lblTOrdersName3 = null;
      this.lblTOrdersPrice3 = null;
      this.lblTOrdersDate3 = null;
      this.lblTOrdersSeller3 = null;
      this.lblTOrdersPassword3 = null;
      this.pnlTOrders3None = null;
      this.btnTOrdersCancel3 = null;
      this.pnlTDeliveries3None = null;
      this.lblVPAvailableBalance = null;
      this.pnlEPLogo = null;
      this.btnEPEditlogo = null;
      this.imgEPLogo = null;
      this.imgEPBack = null;
      this.sedEPStock = null;
      this.lblEPStock = null;
      this.btnEPUpdatestock = null;
      this.lblEPPrice = null;
      this.sedEPPrice = null;
      this.btnEPUpdatePrice = null;
      this.sedEPDeliveryTime = null;
      this.lblEPDeliveryTime = null;
      this.btnEPUpdateTime = null;
      this.edtEPProductName = null;
      this.btnEPUpdateName = null;
      this.btnEPViewProduct = null;
      this.lblEPProductName = null;
      this.lblEPAmountSold = null;
      this.btnVPEditProduct = null;
      this.lblEPCantEdit = null;
      this.btnEPChooseLogo = null;
      this.btnEPResetLogo = null;
      this.tsAdminWelcome = null;
      this.imgBGAdminWelcome = null;
      this.imgWAShop = null;
      this.lblWAShop = null;
      this.imgWAStats = null;
      this.lblWAStats = null;
      this.lblWA = null;
      this.tsAdminStats = null;
      this.imgASbg = null;
      this.cbxASCriteria = null;
      this.lblASView = null;
      this.dbgrdPASStats = null;
      this.lblWABack = null;
      this.imgBack12 = null;
      this.imgBack13 = null;
      this.btnEPDelete = null;
    };
    this.$final = function () {
      this.pcMain = undefined;
      this.tsStartUp = undefined;
      this.tsLogin = undefined;
      this.imgBG1 = undefined;
      this.lblFSCaption1 = undefined;
      this.lblFSCaption2 = undefined;
      this.lblFSCaption3 = undefined;
      this.imgFSSignUp = undefined;
      this.imgFSLogin = undefined;
      this.lblFSLogin = undefined;
      this.lblFSSignUp = undefined;
      this.imgBG2 = undefined;
      this.lblLICaption = undefined;
      this.edtLIUsername = undefined;
      this.edtLIPassword = undefined;
      this.imgLILogin = undefined;
      this.lblLILogin = undefined;
      this.lblLINoAccount1 = undefined;
      this.lblLINoAccount2 = undefined;
      this.btnLIShowHide = undefined;
      this.tsSignUp = undefined;
      this.imgSUbg = undefined;
      this.lblSUCaption = undefined;
      this.edtSUUsername = undefined;
      this.edtSUFirstName = undefined;
      this.edtSUSurname = undefined;
      this.edtSUPassword = undefined;
      this.edtSUConfPassword = undefined;
      this.cbxSUGender = undefined;
      this.lblSUGender = undefined;
      this.chkSUAdminPass = undefined;
      this.edtSUAdminPass = undefined;
      this.imgSUSignUp = undefined;
      this.lblSUSignUp = undefined;
      this.tsWelcome = undefined;
      this.imgWCBG = undefined;
      this.lblWCUsername = undefined;
      this.imgWCShop = undefined;
      this.imgWCProducts = undefined;
      this.imgWCProfile = undefined;
      this.lblWCShop = undefined;
      this.lblWCProfile = undefined;
      this.lblWCProducts = undefined;
      this.lblSULogin2 = undefined;
      this.imgBack4 = undefined;
      this.lblWCBack = undefined;
      this.tsProfile = undefined;
      this.tsListProducts = undefined;
      this.edtSUPhoneNumber = undefined;
      this.tsShop = undefined;
      this.imgSBg = undefined;
      this.pnlSRecent = undefined;
      this.lblSShop = undefined;
      this.btnSAllProducts = undefined;
      this.imgSBack = undefined;
      this.imgBack7 = undefined;
      this.lblSAdmin = undefined;
      this.btnSRecentNext = undefined;
      this.lblSRecent = undefined;
      this.lblSDeliveries = undefined;
      this.lblSRViewall = undefined;
      this.lblSAViewall = undefined;
      this.lblSDViewall = undefined;
      this.imgLPbg = undefined;
      this.lblLPTitle = undefined;
      this.pnlLPProduct1 = undefined;
      this.lblLPPrice1 = undefined;
      this.btnLPView1 = undefined;
      this.btnLPWishlist1 = undefined;
      this.pnlLPProduct2 = undefined;
      this.imgLPLogo2 = undefined;
      this.lblLPPrice2 = undefined;
      this.btnLPView2 = undefined;
      this.btnLPWishlist2 = undefined;
      this.pnlLPProduct3 = undefined;
      this.imgLPLogo3 = undefined;
      this.lblLPPrice3 = undefined;
      this.btnLPView3 = undefined;
      this.btnLPWishlist3 = undefined;
      this.pnlLPProduct4 = undefined;
      this.imgLPLogo4 = undefined;
      this.lblLPPrice4 = undefined;
      this.btnLPView4 = undefined;
      this.btnLPWishlist4 = undefined;
      this.edtLPSearch = undefined;
      this.btnLPSearch = undefined;
      this.memLPDescription1 = undefined;
      this.memLPDescription2 = undefined;
      this.memLPDescription3 = undefined;
      this.memLPDescription4 = undefined;
      this.lblLPName1 = undefined;
      this.lblLPName2 = undefined;
      this.lblLPName3 = undefined;
      this.lblLPName4 = undefined;
      this.lblLPText1 = undefined;
      this.lblLPText2 = undefined;
      this.lblLPText3 = undefined;
      this.lblLPText4 = undefined;
      this.lblLPScore1 = undefined;
      this.lblLPScore2 = undefined;
      this.lblLPScore3 = undefined;
      this.lblLPScore4 = undefined;
      this.imgLPScore4 = undefined;
      this.imgLPScore3 = undefined;
      this.imgLPScore2 = undefined;
      this.pnlLPSpecifications = undefined;
      this.cbxLPCategory = undefined;
      this.btnLPDisplay = undefined;
      this.imgLPBack = undefined;
      this.btnLPFirst = undefined;
      this.btnLPPrior = undefined;
      this.btnLPNext = undefined;
      this.btnLPLast = undefined;
      this.lblLPNavigation = undefined;
      this.cbxLPSortBy = undefined;
      this.rgpLPSortType = undefined;
      this.tsViewProduct = undefined;
      this.imgVPBg = undefined;
      this.lblVPName = undefined;
      this.scrlbxVPInfo = undefined;
      this.pnlVPInfo = undefined;
      this.memVPDescription = undefined;
      this.lblVPSeller = undefined;
      this.lblVPDeliveryTime = undefined;
      this.lblVPStock = undefined;
      this.lblVPReview = undefined;
      this.imgVPReviewScore = undefined;
      this.pbVP1Stars = undefined;
      this.lblVP1Stars = undefined;
      this.pbVP5Stars = undefined;
      this.lblVP2Stars = undefined;
      this.pbVP3Stars = undefined;
      this.lblVP3Stars = undefined;
      this.pbVP4Stars = undefined;
      this.lblVP4Stars = undefined;
      this.pbVP2Stars = undefined;
      this.lblVP5Stars = undefined;
      this.lblVPAdmin = undefined;
      this.lblVPReviewScore = undefined;
      this.imgVPEcoScore = undefined;
      this.lblVPEcoScore = undefined;
      this.lblVPLocation = undefined;
      this.imgVPLogo = undefined;
      this.btnVPWriteReview = undefined;
      this.pnlVP2 = undefined;
      this.btnVPWishList = undefined;
      this.imgVPOrder = undefined;
      this.lblVPOrder = undefined;
      this.lblVPPrice = undefined;
      this.lblSULogin1 = undefined;
      this.imgSUBack = undefined;
      this.imgBack9 = undefined;
      this.btnLPAddToStore = undefined;
      this.tsAddToStore = undefined;
      this.btnSAddToStore = undefined;
      this.imgATSBG = undefined;
      this.imgATSProductLogo = undefined;
      this.edtATSProductName = undefined;
      this.sedATSDeliveryTime = undefined;
      this.lblATSDelivery = undefined;
      this.lblATSDays = undefined;
      this.edtATSLocation = undefined;
      this.lblATSDescription = undefined;
      this.memATSDescription = undefined;
      this.btnATSAddPicture = undefined;
      this.btnATSRemovePicture = undefined;
      this.imgATSAddProduct = undefined;
      this.lblATSAddProduct = undefined;
      this.imgATSBack = undefined;
      this.imgProfileBackground = undefined;
      this.lblPStatistic = undefined;
      this.cbxPStatistic = undefined;
      this.dbgrdPStatistics = undefined;
      this.dsMain = undefined;
      this.qryMain = undefined;
      this.imgPBack = undefined;
      this.dlgOPItemLogo = undefined;
      this.adoMain = undefined;
      this.btnSRecentPrevious = undefined;
      this.pnlSAdmin = undefined;
      this.btnSAdminNext = undefined;
      this.btnSAdminPrevious = undefined;
      this.pnlSDeliveries = undefined;
      this.btnSDeliveriesNext = undefined;
      this.btnSDeliveriesPrevious = undefined;
      this.btnSUShowHide = undefined;
      this.btnSUConfShowHide = undefined;
      this.btnVPReviews1 = undefined;
      this.pnlLPPriceRange = undefined;
      this.lblVPMorethan = undefined;
      this.sedLPLessThan = undefined;
      this.lblVPLessThan = undefined;
      this.sedLPMoreThan = undefined;
      this.tmrReEnabled = undefined;
      this.img1 = undefined;
      this.btnSRView1 = undefined;
      this.btnSRWishlist1 = undefined;
      this.imgSRLogo1 = undefined;
      this.lblSRPrice1 = undefined;
      this.btnSRView2 = undefined;
      this.btnSRWishlist2 = undefined;
      this.imgSRLogo2 = undefined;
      this.lblSRPrice2 = undefined;
      this.btnSRView3 = undefined;
      this.btnSRWishlist3 = undefined;
      this.imgSRLogo3 = undefined;
      this.lblSRPrice3 = undefined;
      this.btnSRView4 = undefined;
      this.btnSRWishlist4 = undefined;
      this.imgSRLogo4 = undefined;
      this.lblSRPrice4 = undefined;
      this.img2 = undefined;
      this.btnSAView1 = undefined;
      this.btnSAWishlist1 = undefined;
      this.imgSALogo1 = undefined;
      this.lblSAPrice1 = undefined;
      this.btnSAView2 = undefined;
      this.btnSAWishlist2 = undefined;
      this.imgSALogo2 = undefined;
      this.lblSAPrice2 = undefined;
      this.btnSAView3 = undefined;
      this.btnSAWishlist3 = undefined;
      this.imgSALogo3 = undefined;
      this.lblSAPrice3 = undefined;
      this.btnSAView4 = undefined;
      this.btnSAWishlist4 = undefined;
      this.imgSALogo4 = undefined;
      this.lblSAPrice4 = undefined;
      this.imgSALogo5 = undefined;
      this.btnSDView1 = undefined;
      this.btnSDWishlist1 = undefined;
      this.imgSDLogo1 = undefined;
      this.lblSDPrice1 = undefined;
      this.btnSDView2 = undefined;
      this.btnSDWishlist2 = undefined;
      this.imgSDLogo2 = undefined;
      this.lblSDPrice2 = undefined;
      this.btnSDView3 = undefined;
      this.btnSDWishlist3 = undefined;
      this.imgSDLogo3 = undefined;
      this.lblSDPrice3 = undefined;
      this.btnSDView4 = undefined;
      this.btnSDWishlist4 = undefined;
      this.imgSDLogo4 = undefined;
      this.lblSDPrice4 = undefined;
      this.imgLPLogo1 = undefined;
      this.imgLPScore1 = undefined;
      this.lblATSPrice1 = undefined;
      this.sedATSPrice = undefined;
      this.lblATSPrice2 = undefined;
      this.lblLPStock1 = undefined;
      this.lblLPStock2 = undefined;
      this.lblLPStock3 = undefined;
      this.lblLPStock4 = undefined;
      this.tsEditProduct = undefined;
      this.imgEPBg = undefined;
      this.pnlPBalance = undefined;
      this.lblPInfo1 = undefined;
      this.lblPInfo2 = undefined;
      this.sedPAddBalance = undefined;
      this.btnPAddPoints = undefined;
      this.lblPInfo3 = undefined;
      this.lblPCurrentBalance = undefined;
      this.lblPNewBalance = undefined;
      this.lblCurrentSellerID = undefined;
      this.imgPTransactions = undefined;
      this.lblPTransactions = undefined;
      this.tsTransactions = undefined;
      this.imgTransactionsBg = undefined;
      this.lblOrders = undefined;
      this.lblDeliveries = undefined;
      this.lblTransactions = undefined;
      this.btnOrdersDown = undefined;
      this.btnOrdersUp = undefined;
      this.btnDeliveriesUp = undefined;
      this.btnTransactionsUp = undefined;
      this.btnDeliveriesDown = undefined;
      this.btnTransactionsDown = undefined;
      this.pnlTTransaction1 = undefined;
      this.pnlTOrders1 = undefined;
      this.lblTTransactions = undefined;
      this.imgTOrdersLogo1 = undefined;
      this.lblTOrdersName1 = undefined;
      this.lblTOrdersPrice1 = undefined;
      this.lblTOrdersDate1 = undefined;
      this.lblTOrdersSeller1 = undefined;
      this.lblTOrdersPassword1 = undefined;
      this.pnlTDeliveries1 = undefined;
      this.lblTDeliveriesName1 = undefined;
      this.lblTDeliveriesPrice1 = undefined;
      this.lblTDeliveriesDate1 = undefined;
      this.lblTDeliveriesBuyer1 = undefined;
      this.edtDeliveriesPassword1 = undefined;
      this.btnDeliveriesConfirm1 = undefined;
      this.lblTTransactionOrdered1 = undefined;
      this.lblTTransactionBuyer1 = undefined;
      this.lblTTransactionSeller1 = undefined;
      this.lblTTransactionName1 = undefined;
      this.lblTTransactionsDelivered1 = undefined;
      this.lblTTransactionType1 = undefined;
      this.imgBack6 = undefined;
      this.pnlTOrders1None = undefined;
      this.pnlTDeliveries1None = undefined;
      this.pnlTTransactions1None = undefined;
      this.lblTDeliveriesContact1 = undefined;
      this.pnlTDeliveries2 = undefined;
      this.lblTDeliveriesName2 = undefined;
      this.lblTDeliveriesPrice2 = undefined;
      this.lblTDeliveriesDate2 = undefined;
      this.lblTDeliveriesBuyer2 = undefined;
      this.lblTDeliveriesContact2 = undefined;
      this.edtDeliveriesPassword2 = undefined;
      this.btnDeliveriesConfirm2 = undefined;
      this.pnlTDeliveries2None = undefined;
      this.pnlTDeliveries3 = undefined;
      this.lblTDeliveriesName3 = undefined;
      this.lblTDeliveriesPrice3 = undefined;
      this.lblTDeliveriesDate3 = undefined;
      this.lblTDeliveriesBuyer3 = undefined;
      this.lblTDeliveriesContact3 = undefined;
      this.edtDeliveriesPassword3 = undefined;
      this.btnDeliveriesConfirm3 = undefined;
      this.lblTTransactionPrice1 = undefined;
      this.pnlTTransaction2 = undefined;
      this.lblTTransactionOrdered2 = undefined;
      this.lblTTransactionBuyer2 = undefined;
      this.lblTTransactionSeller2 = undefined;
      this.lblTTransactionName2 = undefined;
      this.lblTTransactionsDelivered2 = undefined;
      this.lblTTransactionType2 = undefined;
      this.lblTTransactionPrice2 = undefined;
      this.pnlTTransactions2None = undefined;
      this.pnlTTransaction3 = undefined;
      this.lblTTransactionOrdered3 = undefined;
      this.lblTTransactionBuyer3 = undefined;
      this.lblTTransactionSeller3 = undefined;
      this.lblTTransactionName3 = undefined;
      this.lblTTransactionsDelivered3 = undefined;
      this.lblTTransactionType3 = undefined;
      this.lblTTransactionPrice3 = undefined;
      this.pnlTTransactions3None = undefined;
      this.btnTOrdersCancel1 = undefined;
      this.pnlTOrders2 = undefined;
      this.imgTOrdersLogo2 = undefined;
      this.lblTOrdersName2 = undefined;
      this.lblTOrdersPrice2 = undefined;
      this.lblTOrdersDate2 = undefined;
      this.lblTOrdersSeller2 = undefined;
      this.lblTOrdersPassword2 = undefined;
      this.pnlTOrders2None = undefined;
      this.btnTOrdersCancel2 = undefined;
      this.pnlTOrders3 = undefined;
      this.imgTOrdersLogo3 = undefined;
      this.lblTOrdersName3 = undefined;
      this.lblTOrdersPrice3 = undefined;
      this.lblTOrdersDate3 = undefined;
      this.lblTOrdersSeller3 = undefined;
      this.lblTOrdersPassword3 = undefined;
      this.pnlTOrders3None = undefined;
      this.btnTOrdersCancel3 = undefined;
      this.pnlTDeliveries3None = undefined;
      this.lblVPAvailableBalance = undefined;
      this.pnlEPLogo = undefined;
      this.btnEPEditlogo = undefined;
      this.imgEPLogo = undefined;
      this.imgEPBack = undefined;
      this.sedEPStock = undefined;
      this.lblEPStock = undefined;
      this.btnEPUpdatestock = undefined;
      this.lblEPPrice = undefined;
      this.sedEPPrice = undefined;
      this.btnEPUpdatePrice = undefined;
      this.sedEPDeliveryTime = undefined;
      this.lblEPDeliveryTime = undefined;
      this.btnEPUpdateTime = undefined;
      this.edtEPProductName = undefined;
      this.btnEPUpdateName = undefined;
      this.btnEPViewProduct = undefined;
      this.lblEPProductName = undefined;
      this.lblEPAmountSold = undefined;
      this.btnVPEditProduct = undefined;
      this.lblEPCantEdit = undefined;
      this.btnEPChooseLogo = undefined;
      this.btnEPResetLogo = undefined;
      this.tsAdminWelcome = undefined;
      this.imgBGAdminWelcome = undefined;
      this.imgWAShop = undefined;
      this.lblWAShop = undefined;
      this.imgWAStats = undefined;
      this.lblWAStats = undefined;
      this.lblWA = undefined;
      this.tsAdminStats = undefined;
      this.imgASbg = undefined;
      this.cbxASCriteria = undefined;
      this.lblASView = undefined;
      this.dbgrdPASStats = undefined;
      this.lblWABack = undefined;
      this.imgBack12 = undefined;
      this.imgBack13 = undefined;
      this.btnEPDelete = undefined;
      pas["Vcl.Forms"].TForm.$final.call(this);
    };
    this.lblFSLoginClick = function (Sender) {
      $mod.tsPreviousPage = this.pcMain.FPage;
      this.pcMain.SetActivePage(this.tsLogin);
      this.tsLogin.SetFocus();
    };
    this.FormActivate = function (Sender) {
      $mod.TextEncryption = pas.Encryption_u.tEncryption.$create("CreateEncryption");
      $mod.iAdminreviewedPosition = 1;
      $mod.iRecentPosition = 1;
      $mod.iDeliveriesPosition = 1;
      this.pcMain.SetActivePage(this.tsStartUp);
      $mod.tsPreviousPage = this.pcMain.FPage;
    };
    this.btnLIShowHideClick = function (Sender) {
      if (this.edtLIPassword.GetPasswordChar() === "*") {
        this.btnLIShowHide.Glyph.LoadFromFile("Hide.bmp");
        this.edtLIPassword.SetPasswordChar("\x00");
      } else {
        this.btnLIShowHide.Glyph.LoadFromFile("Show.bmp");
        this.edtLIPassword.SetPasswordChar("*");
      };
    };
    this.lblFSSignUpClick = function (Sender) {
      $mod.tsPreviousPage = this.pcMain.FPage;
      this.pcMain.SetActivePage(this.tsSignUp);
    };
    this.chkSUAdminPassClick = function (Sender) {
      if (this.chkSUAdminPass.GetC()) {
        this.edtSUAdminPass.SetEnabled(true);
      } else this.edtSUAdminPass.SetEnabled(false);
    };
    this.imgBack4Click = function (Sender) {
      this.pcMain.SetActivePage(this.tsStartUp);
    };
    this.lblLINoAccount2Click = function (Sender) {
      $mod.tsPreviousPage = this.pcMain.FPage;
      this.pcMain.SetActivePage(this.tsSignUp);
    };
    this.lblSULogin2Click = function (Sender) {
      $mod.tsPreviousPage = this.pcMain.FPage;
      this.pcMain.SetActivePage(this.tsLogin);
    };
    this.lblSUSignUpClick = async function (Sender) {
      var tf = null;
      var sNextID = "";
      var sAdminPass = "";
      var bAdmin = false;
      if (this.edtSUUsername.GetText().length < 3) {
        this.edtSUUsername.SetColor(255);
        (await pas["Vcl.Dialogs"].ShowMessage("The username is too short"));
        this.edtSUUsername.SetColor(16777215);
        this.edtSUUsername.SetFocus();
        return;
      };
      if (this.edtSUFirstName.GetText().length < 3) {
        this.edtSUFirstName.SetColor(255);
        (await pas["Vcl.Dialogs"].ShowMessage("The name is too short"));
        this.edtSUFirstName.SetColor(16777215);
        this.edtSUFirstName.SetFocus();
        return;
      };
      if (this.edtSUSurname.GetText().length < 3) {
        this.edtSUSurname.SetColor(255);
        (await pas["Vcl.Dialogs"].ShowMessage("The Surname is too short"));
        this.edtSUSurname.SetColor(16777215);
        this.edtSUSurname.SetFocus();
        return;
      };
      if (this.edtSUPhoneNumber.GetText() === "") {
        this.edtSUPhoneNumber.SetColor(255);
        (await pas["Vcl.Dialogs"].ShowMessage("Please enter your Phone Number"));
        this.edtSUPhoneNumber.SetColor(16777215);
        this.edtSUPhoneNumber.SetFocus();
        return;
      };
      if (this.edtSUPassword.GetText().length < 6) {
        this.edtSUPassword.SetColor(255);
        (await pas["Vcl.Dialogs"].ShowMessage("The password is too short"));
        this.edtSUPassword.SetColor(16777215);
        this.edtSUPassword.SetFocus();
        return;
      };
      if (this.edtSUConfPassword.GetText() === "") {
        this.edtSUConfPassword.SetColor(255);
        (await pas["Vcl.Dialogs"].ShowMessage("Please confirm your Password"));
        this.edtSUConfPassword.SetColor(16777215);
        this.edtSUConfPassword.SetFocus();
        return;
      };
      if (this.cbxSUGender.GetIdx() === -1) {
        this.cbxSUGender.Style = pas["Vcl.StdCtrls"].TComboBoxStyle.csDropDown;
        this.cbxSUGender.SetText("<Gender>");
        this.cbxSUGender.SetColor(255);
        (await pas["Vcl.Dialogs"].ShowMessage("Please choose your gender"));
        this.cbxSUGender.Style = pas["Vcl.StdCtrls"].TComboBoxStyle.csDropDownList;
        this.cbxSUGender.SetColor(16777215);
        return;
      };
      if (this.edtSUPhoneNumber.GetText().charAt(0) !== "0") {
        this.edtSUPhoneNumber.SetColor(255);
        (await pas["Vcl.Dialogs"].ShowMessage("Invalid Phone Number (Must start with a 0)"));
        this.edtSUPhoneNumber.SetColor(16777215);
        this.edtSUPhoneNumber.SetFocus();
        return;
      };
      if (this.edtSUPhoneNumber.GetText().length !== 10) {
        this.edtSUPhoneNumber.SetColor(255);
        (await pas["Vcl.Dialogs"].ShowMessage("Invalid Phone Number (Must be 10 characters long)"));
        this.edtSUPhoneNumber.SetColor(16777215);
        this.edtSUPhoneNumber.SetFocus();
        return;
      };
      if (this.edtSUPassword.GetText() !== this.edtSUConfPassword.GetText()) {
        this.edtSUPassword.SetColor(255);
        this.edtSUConfPassword.SetColor(255);
        (await pas["Vcl.Dialogs"].ShowMessage("Your passwords do not match"));
        this.edtSUPassword.SetColor(16777215);
        this.edtSUConfPassword.SetColor(16777215);
        this.edtSUPassword.SetFocus();
        return;
      };
      if (this.chkSUAdminPass.GetC()) {
        if (this.edtSUAdminPass.GetText() === "") {
          this.edtSUAdminPass.SetColor(255);
          (await pas["Vcl.Dialogs"].ShowMessage("Please enter the Admin Password (Or uncheck it if you're a regular user)"));
          this.edtSUAdminPass.SetColor(16777215);
          this.edtSUAdminPass.SetFocus();
          return;
        };
        if (!pas["System.SysUtils"].FileExists("AdminPassword.txt")) {
          sAdminPass = "PAT2023Admin";
        } else {
          pas["System.SysUtils"].AssignFile({get: function () {
              return tf;
            }, set: function (v) {
              tf = v;
            }},"Adminpassword.txt");
          pas["System.SysUtils"].Reset(tf);
          while (!pas["System.SysUtils"].Eof(tf)) {
            pas["System.SysUtils"].Readln(tf,{get: function () {
                return sAdminPass;
              }, set: function (v) {
                sAdminPass = v;
              }});
          };
          pas["System.SysUtils"].CloseFile(tf);
        };
        if (this.edtSUAdminPass.GetText() !== sAdminPass) {
          this.edtSUAdminPass.SetColor(255);
          (await pas["Vcl.Dialogs"].ShowMessage("Admin Password is incorrect"));
          this.edtSUAdminPass.SetColor(16777215);
          this.edtSUAdminPass.SetFocus();
          return;
        } else bAdmin = true;
      };
      sNextID = this.CalculateNextID("U");
      (await pas["Vcl.Dialogs"].ShowMessage(sNextID));
      this.SwitchToUsers();
      this.adoMain.First();
      while (!this.adoMain.GetEof()) {
        if (this.adoMain.GetStr("Username") === this.edtSUUsername.GetText()) {
          this.edtSUUsername.SetColor(255);
          (await pas["Vcl.Dialogs"].ShowMessage("An account with this username already exists"));
          this.edtSUUsername.SetColor(16777215);
          this.edtSUUsername.SetFocus();
          return;
        };
        this.adoMain.Next();
      };
      this.adoMain.Append();
      this.adoMain.Insert();
      this.adoMain.SetValue("UserID",sNextID);
      this.adoMain.SetValue("Username",this.edtSUUsername.GetText());
      $mod.TextEncryption.SetText(this.edtSUPassword.GetText());
      this.adoMain.SetValue("Password",$mod.TextEncryption.GetEncryptedText());
      this.adoMain.SetValue("FirstName",this.edtSUFirstName.GetText());
      this.adoMain.SetValue("Surname",this.edtSUSurname.GetText());
      this.adoMain.SetValue("PhoneNumber",this.edtSUPhoneNumber.GetText());
      this.adoMain.SetValue("StorePoints",0);
      if (this.cbxSUGender.GetIdx() === 0) this.adoMain.SetValue("Gender","M");
      if (this.cbxSUGender.GetIdx() === 1) this.adoMain.SetValue("Gender","F");
      if (this.cbxSUGender.GetIdx() === 2) this.adoMain.SetValue("Gender","O");
      if (bAdmin === true) {
        this.adoMain.SetValue("Role","A");
        $mod.sCurrentUserType = "A";
      } else {
        this.adoMain.SetValue("Role","U");
        $mod.sCurrentUserType = "U";
      };
      this.adoMain.Post();
      (await pas["Vcl.Dialogs"].ShowMessage("Account successfully created!"));
      $mod.sCurrentUserKey = sNextID;
      $mod.tsPreviousPage = this.pcMain.FPage;
      if (bAdmin === false) {
        this.pcMain.SetActivePage(this.tsWelcome)}
       else this.pcMain.SetActivePage(this.tsAdminWelcome);
    };
    this.lblWCShopClick = async function (Sender) {
      $mod.iAdminreviewedPosition = 1;
      $mod.iRecentPosition = 1;
      $mod.iDeliveriesPosition = 1;
      (await this.Displayshop());
      $mod.tsPreviousPage = this.pcMain.FPage;
      this.pcMain.SetActivePage(this.tsShop);
    };
    this.lblSRViewallMouseEnter = function (Sender) {
      rtl.as(Sender,pas["Vcl.StdCtrls"].TLabel).Font.SetStyle(rtl.createSet(pas["Vcl.Graphics"].TFontStyle.fsBold,pas["Vcl.Graphics"].TFontStyle.fsUnderline));
    };
    this.lblSRViewallMouseLeave = function (Sender) {
      rtl.as(Sender,pas["Vcl.StdCtrls"].TLabel).Font.SetStyle(rtl.createSet(pas["Vcl.Graphics"].TFontStyle.fsBold));
    };
    this.btnSAllProductsClick = async function (Sender) {
      (await this.StorelistedProducts("All products","ItemName","ASC"));
      (await this.DisplayListedProducts(1));
      $mod.iListPosition = 1;
      this.cbxLPSortBy.SetIdx(-1);
      this.rgpLPSortType.SetIdx(-1);
      this.cbxLPCategory.SetIdx(-1);
      $mod.tsPreviousPage = this.pcMain.FPage;
      this.pcMain.SetActivePage(this.tsListProducts);
    };
    this.btnSRView1Click = async function (Sender) {
      (await this.ViewProduct($mod.arrDRecentPID[$mod.iRecentPosition - 1]));
    };
    this.btnLPAddToStoreClick = function (Sender) {
      $mod.tsPreviousPage = this.pcMain.FPage;
      this.pcMain.SetActivePage(this.tsAddToStore);
    };
    this.btnSAddToStoreClick = function (Sender) {
      $mod.tsPreviousPage = this.pcMain.FPage;
      this.pcMain.SetActivePage(this.tsAddToStore);
    };
    this.btnVPWriteReviewClick = async function (Sender) {
      if ($mod.sCurrentUserType === "U") {
        (await pas.ReviewProducts_u.frmReviewProduct.ShowModal());
      } else (await pas.EcoScoreCalculator_u.frmEcoScoreCalculator.ShowModal());
    };
    this.lblWCProfileClick = function (Sender) {
      var bflag = false;
      this.sedPAddBalance.SetV(0);
      this.cbxPStatistic.SetIdx(-1);
      this.cbxPStatistic.SetText("<Choose what to display>");
      this.lblPStatistic.SetCaption("<Chosen Statistic to display>");
      this.SwitchToUsers();
      this.adoMain.First();
      bflag = false;
      while (!this.adoMain.GetEof() && (bflag === false)) {
        if (this.adoMain.GetStr("UserID") === $mod.sCurrentUserKey) {
          this.lblPCurrentBalance.SetCaption(pas["System.SysUtils"].IntToStr(this.adoMain.GetInt("StorePoints")) + " Points");
          this.lblPNewBalance.SetCaption(this.lblPCurrentBalance.GetCaption());
          bflag = true;
        } else this.adoMain.Next();
      };
      $mod.tsPreviousPage = this.pcMain.FPage;
      this.pcMain.SetActivePage(this.tsProfile);
    };
    this.lblVPOrderClick = async function (Sender) {
      var sPassword = "";
      var bflag = false;
      var iProductPrice = 0;
      var sCurrentSellerID = "";
      var iResponse = 0;
      var ipos = 0;
      var i = 0;
      var iUserCosts = 0;
      var sTransactionPassword = "";
      var sNextTransactionID = "";
      var sPrice = "";
      var arrPendingPurchasesID = rtl.arraySetLength(null,"",1000);
      var iCurrentStock = 0;
      var iamountofpurchases = 0;
      sPrice = this.lblVPPrice.GetCaption();
      ipos = pas.System.Pos(" ",sPrice);
      pas.System.Delete({get: function () {
          return sPrice;
        }, set: function (v) {
          sPrice = v;
        }},1,ipos - 1);
      iProductPrice = pas["System.SysUtils"].StrToInt(sPrice);
      if (this.lblVPOrder.GetCaption() === "Order      ") {
        this.SwitchToTransactions();
        this.adoMain.First();
        bflag = false;
        iUserCosts = iProductPrice;
        this.adoMain.SetFiltered(false);
        this.adoMain.SetFilter("(BuyerID = " + pas["System.SysUtils"].QuotedStr($mod.sCurrentUserKey) + ") AND (Transactionstatus = 'pending')");
        this.adoMain.SetFiltered(true);
        this.adoMain.SetSort("ProductID ASC");
        iamountofpurchases = this.adoMain.GetCount();
        this.adoMain.First();
        for (var $l = 1, $end = iamountofpurchases; $l <= $end; $l++) {
          i = $l;
          arrPendingPurchasesID[i - 1] = this.adoMain.GetStr("ProductID");
          this.adoMain.Next();
        };
        this.SwitchToProducts();
        for (var $l1 = 1, $end1 = iamountofpurchases; $l1 <= $end1; $l1++) {
          i = $l1;
          this.adoMain.First();
          bflag = false;
          while (!this.adoMain.GetEof() && (bflag === false)) {
            if (this.adoMain.GetStr("ProductID") === arrPendingPurchasesID[i - 1]) {
              iUserCosts = this.adoMain.GetInt("Price") + iUserCosts;
              bflag = true;
            } else this.adoMain.Next();
          };
        };
        sCurrentSellerID = this.lblCurrentSellerID.GetCaption();
        bflag = false;
        this.SwitchToUsers();
        this.adoMain.First();
        while (!this.adoMain.GetEof() && (bflag === false)) {
          if ($mod.sCurrentUserKey === this.adoMain.GetStr("UserID")) {
            bflag = true;
            if (iUserCosts > this.adoMain.GetInt("StorePOints")) {
              (await pas["Vcl.Dialogs"].ShowMessage("You can't afford this product due to past transaction"));
              return;
            };
            sPassword = (await pas["Vcl.Dialogs"].InputBox("Enter your Password","Password",""));
            $mod.TextEncryption.SetText(sPassword);
            if ($mod.TextEncryption.GetEncryptedText() === this.adoMain.GetStr("Password")) {
              iResponse = (await pas["Vcl.Dialogs"].MessageDlg("Are you sure you want to order this product?",pas["Vcl.Dialogs"].TMsgDlgType.mtConfirmation,rtl.createSet(pas["Vcl.Dialogs"].TMsgDlgBtn.mbYes,pas["Vcl.Dialogs"].TMsgDlgBtn.mbNo),0));
              if (iResponse === 6) {
                sTransactionPassword = "";
                for (i = 1; i <= 6; i++) {
                  sTransactionPassword = sTransactionPassword + pas["System.SysUtils"].IntToStr(pas.System.Random(10));
                };
                sNextTransactionID = this.CalculateNextID("T");
                this.adoMain.Append();
                this.adoMain.SetValue("TransactionID",sNextTransactionID);
                this.adoMain.SetValue("BuyerID",$mod.sCurrentUserKey);
                this.adoMain.SetValue("SellerID",sCurrentSellerID);
                this.adoMain.SetValue("ProductID",$mod.sCurrentProductID);
                this.adoMain.SetValue("DateOfOrder",pas["System.SysUtils"].Date());
                this.adoMain.SetValue("DateOFPickup",pas["System.Variants"].Null());
                this.adoMain.SetValue("TransactionStatus","Pending");
                this.adoMain.SetValue("Transactionpassword",sNextTransactionID + sTransactionPassword);
                this.adoMain.Post();
                bflag = false;
                this.SwitchToProducts();
                this.adoMain.First();
                while (!this.adoMain.GetEof() && (bflag === false)) {
                  if (this.adoMain.GetStr("ProductID") === $mod.sCurrentProductID) {
                    iCurrentStock = this.adoMain.GetInt("Stock");
                    this.adoMain.Edit();
                    this.adoMain.SetValue("Stock",iCurrentStock - 1);
                    this.adoMain.Post();
                    bflag = true;
                  } else this.adoMain.Next();
                };
                (await pas["Vcl.Dialogs"].ShowMessage("Order successful!"));
                (await pas["Vcl.Dialogs"].ShowMessage("The password for this transaction is " + sNextTransactionID + sTransactionPassword + "."));
                this.StoreAllTransactions();
                $mod.iTDeliveryposition = 1;
                $mod.iTOrderposition = 1;
                $mod.iTTransactionPosition = 1;
                this.ViewOrders($mod.iTOrderposition);
                this.ViewDeliveries($mod.iTDeliveryposition);
                this.viewTransactions($mod.iTTransactionPosition);
                $mod.tsPreviousPage = this.pcMain.FPage;
                this.pcMain.SetActivePage(this.tsTransactions);
              } else {
                return;
              };
            } else {
              (await pas["Vcl.Dialogs"].ShowMessage("Incorrect Password"));
              return;
            };
          } else this.adoMain.Next();
        };
      };
    };
    this.edtLIUsernameChange = function (Sender) {
      var iPosition = 0;
      var sword = "";
      sword = rtl.as(Sender,pas["Vcl.StdCtrls"].TEdit).GetText();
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
    this.edtLIPasswordChange = function (Sender) {
      var iPosition = 0;
      var sword = "";
      sword = rtl.as(Sender,pas["Vcl.StdCtrls"].TEdit).GetText();
      iPosition = rtl.as(Sender,pas["Vcl.StdCtrls"].TEdit).GetSelStart();
      if (!(sword.charCodeAt(iPosition - 1) in rtl.createSet(null,97,122,null,65,90,95,45,null,48,57,42,64))) {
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
      sword = rtl.as(Sender,pas["Vcl.StdCtrls"].TEdit).GetText();
      iPosition = rtl.as(Sender,pas["Vcl.StdCtrls"].TEdit).GetSelStart();
      if (!(sword.charCodeAt(iPosition - 1) in rtl.createSet(null,97,122,null,65,90,32))) {
        pas.System.Delete({get: function () {
            return sword;
          }, set: function (v) {
            sword = v;
          }},iPosition,1);
        rtl.as(Sender,pas["Vcl.StdCtrls"].TEdit).SetText(sword);
        rtl.as(Sender,pas["Vcl.StdCtrls"].TEdit).SetSelStart(iPosition - 1);
      };
    };
    this.btnATSAddPictureClick = async function (Sender) {
      if ((await this.dlgOPItemLogo.Execute())) {
        this.imgATSProductLogo.FPicture.LoadFromFile(this.dlgOPItemLogo.FFile);
      };
    };
    this.lblATSAddProductClick = async function (Sender) {
      var sNewProductID = "";
      var sSellerID = "";
      var sItemName = "";
      var sItemLocation = "";
      var iItemPrice = 0;
      var iDeliveryTime = 0;
      var i = 0;
      var iResponse = 0;
      var tf = null;
      if (this.edtATSProductName.GetText() === "") {
        this.edtATSProductName.SetColor(255);
        (await pas["Vcl.Dialogs"].ShowMessage("You need to enter the product's name"));
        this.edtATSProductName.SetColor(16777215);
        this.edtATSProductName.SetFocus();
        return;
      };
      this.SwitchToProducts();
      this.adoMain.First();
      while (!this.adoMain.GetEof()) {
        if (this.adoMain.GetStr("SellerID") === $mod.sCurrentUserKey) {
          if (pas["System.SysUtils"].UpperCase(this.adoMain.GetStr("ItemName")) === pas["System.SysUtils"].UpperCase(this.edtATSProductName.GetText())) {
            this.edtATSProductName.SetColor(255);
            (await pas["Vcl.Dialogs"].ShowMessage("You already created a product with this name."));
            this.edtATSProductName.SetColor(16777215);
            this.edtATSProductName.SetFocus();
            return;
          } else this.adoMain.Next();
        } else this.adoMain.Next();
      };
      if (this.sedATSPrice.GetV() === 0) {
        this.sedATSPrice.SetColor(255);
        (await pas["Vcl.Dialogs"].ShowMessage("You need to enter the product's price"));
        this.sedATSPrice.SetColor(16777215);
        this.sedATSPrice.SetFocus();
        return;
      };
      if (this.edtATSLocation.GetText() === "") {
        this.edtATSLocation.SetColor(255);
        (await pas["Vcl.Dialogs"].ShowMessage("You need to enter the product's Delivery Location"));
        this.edtATSLocation.SetColor(16777215);
        this.edtATSLocation.SetFocus();
        return;
      };
      if (this.sedATSDeliveryTime.GetV() === 0) {
        this.sedATSDeliveryTime.SetColor(255);
        (await pas["Vcl.Dialogs"].ShowMessage("You need to specify the delivery time of the product"));
        this.sedATSDeliveryTime.SetColor(16777215);
        this.sedATSDeliveryTime.SetFocus();
        return;
      };
      if (this.memATSDescription.Lines.GetLine(0) === "") {
        this.memATSDescription.SetColor(255);
        (await pas["Vcl.Dialogs"].ShowMessage("Please don't leave the first line of your description open"));
        this.memATSDescription.SetColor(16777215);
        this.memATSDescription.SetFocus();
        return;
      };
      iResponse = (await pas["Vcl.Dialogs"].MessageDlg("Are you sure about the product's specifications?",pas["Vcl.Dialogs"].TMsgDlgType.mtConfirmation,rtl.createSet(pas["Vcl.Dialogs"].TMsgDlgBtn.mbYes,pas["Vcl.Dialogs"].TMsgDlgBtn.mbNo),0));
      if (iResponse === 7) {
        return;
      };
      sSellerID = $mod.sCurrentUserKey;
      sItemName = this.edtATSProductName.GetText();
      sItemLocation = this.edtATSLocation.GetText();
      iDeliveryTime = this.sedATSDeliveryTime.GetV();
      iItemPrice = this.sedATSPrice.GetV();
      this.SwitchToProducts();
      this.adoMain.SetSort("ProductID ASC");
      this.adoMain.Last();
      sNewProductID = this.CalculateNextID("P");
      pas["System.SysUtils"].AssignFile({get: function () {
          return tf;
        }, set: function (v) {
          tf = v;
        }},"ProductDescriptions\\" + sNewProductID + ".txt");
      pas["System.SysUtils"].Rewrite(tf);
      pas["System.SysUtils"].Append(tf);
      for (var $l = 0, $end = this.memATSDescription.Lines.GetCount(); $l <= $end; $l++) {
        i = $l;
        pas["System.SysUtils"].Writeln(tf,this.memATSDescription.Lines.GetLine(i));
      };
      pas["System.SysUtils"].CloseFile(tf);
      this.imgATSProductLogo.FPicture.SaveToFile("ProductLogos\\" + sNewProductID + ".png");
      this.adoMain.Append();
      this.adoMain.SetValue("ProductID",sNewProductID);
      this.adoMain.SetValue("SellerID",sSellerID);
      this.adoMain.SetValue("ItemName",sItemName);
      this.adoMain.SetValue("Stock",1);
      this.adoMain.SetValue("Price",iItemPrice);
      this.adoMain.SetValue("DeliveryTime",iDeliveryTime);
      this.adoMain.SetValue("ProductLocation",sItemLocation);
      this.adoMain.SetValue("EcoValue",-1);
      this.adoMain.SetValue("Sold",0);
      this.adoMain.Post();
      (await pas["Vcl.Dialogs"].ShowMessage("Product has been successfully add to the store!"));
      (await this.ViewProduct(sNewProductID));
    };
    this.edtATSLocationChange = function (Sender) {
      var iPosition = 0;
      var sword = "";
      sword = rtl.as(Sender,pas["Vcl.StdCtrls"].TEdit).GetText();
      iPosition = rtl.as(Sender,pas["Vcl.StdCtrls"].TEdit).GetSelStart();
      if (!(sword.charCodeAt(iPosition - 1) in rtl.createSet(null,97,122,null,65,90,95,45,44,59,null,48,57,64,32))) {
        pas.System.Delete({get: function () {
            return sword;
          }, set: function (v) {
            sword = v;
          }},iPosition,1);
        rtl.as(Sender,pas["Vcl.StdCtrls"].TEdit).SetText(sword);
        rtl.as(Sender,pas["Vcl.StdCtrls"].TEdit).SetSelStart(iPosition - 1);
      };
    };
    this.lblLILoginClick = async function (Sender) {
      var sEnteredUsername = "";
      var sEnteredPassword = "";
      var bflag = false;
      if (this.edtLIUsername.GetText() === "") {
        this.edtLIUsername.SetColor(255);
        (await pas["Vcl.Dialogs"].ShowMessage("Please enter a username"));
        this.edtLIUsername.SetColor(16777215);
        this.edtLIUsername.SetFocus();
        return;
      };
      if (this.edtLIPassword.GetText() === "") {
        this.edtLIPassword.SetColor(255);
        (await pas["Vcl.Dialogs"].ShowMessage("Please enter a password"));
        this.edtLIPassword.SetColor(16777215);
        this.edtLIPassword.SetFocus();
        return;
      };
      sEnteredUsername = this.edtLIUsername.GetText();
      sEnteredPassword = this.edtLIPassword.GetText();
      bflag = false;
      this.SwitchToUsers();
      this.adoMain.First();
      while (!this.adoMain.GetEof() && (bflag === false)) {
        if (pas["System.SysUtils"].UpperCase(this.adoMain.GetStr("Username")) === pas["System.SysUtils"].UpperCase(sEnteredUsername)) {
          $mod.TextEncryption.SetText(this.adoMain.GetStr("Password"));
          if ($mod.TextEncryption.GetDecryptedText() === sEnteredPassword) {
            bflag = true;
            $mod.sCurrentUserType = this.adoMain.GetStr("Role");
            $mod.sCurrentUserKey = this.adoMain.GetStr("UserID");
            $mod.sCurrentUserName = this.adoMain.GetStr("Username");
          };
        };
        this.adoMain.Next();
      };
      if (bflag === true) {
        (await pas["Vcl.Dialogs"].ShowMessage("You have successfully logged in!"));
        $mod.tsPreviousPage = this.pcMain.FPage;
        if ($mod.sCurrentUserType === "U") this.pcMain.SetActivePage(this.tsWelcome);
        if ($mod.sCurrentUserType === "A") this.pcMain.SetActivePage(this.tsAdminWelcome);
      };
    };
    this.lblSRViewallClick = async function (Sender) {
      (await this.StorelistedProducts("All products","ProductID","DESC"));
      (await this.DisplayListedProducts(1));
      $mod.iListPosition = 1;
      $mod.tsPreviousPage = this.pcMain.FPage;
      this.pcMain.SetActivePage(this.tsListProducts);
    };
    this.lblSAViewallClick = async function (Sender) {
      (await this.StorelistedProducts("Admin-Reviewed Products","ProductID","DESC"));
      (await this.DisplayListedProducts(1));
      $mod.iListPosition = 1;
      $mod.tsPreviousPage = this.pcMain.FPage;
      this.pcMain.SetActivePage(this.tsListProducts);
    };
    this.lblSDViewallClick = async function (Sender) {
      (await this.StorelistedProducts("All Products","DeliveryTime","DESC"));
      (await this.DisplayListedProducts(1));
      $mod.iListPosition = 1;
      $mod.tsPreviousPage = this.pcMain.FPage;
      this.pcMain.SetActivePage(this.tsListProducts);
    };
    this.btnSRecentNextClick = function (Sender) {
      if (($mod.iRecentPosition + 1) < ($mod.iRecentAmount - 3)) {
        $mod.iRecentPosition += 1;
        this.DisplayRecent();
      };
    };
    this.btnSRecentPreviousClick = function (Sender) {
      if (($mod.iRecentPosition - 1) > 0) {
        $mod.iRecentPosition -= 1;
        this.DisplayRecent();
      };
    };
    this.btnSAdminPreviousClick = function (Sender) {
      if (($mod.iAdminreviewedPosition - 1) > 0) {
        $mod.iAdminreviewedPosition -= 1;
        this.DisplayAdminReviewed();
      };
    };
    this.btnSAdminNextClick = function (Sender) {
      if ((($mod.iAdminreviewedPosition + 1) < ($mod.iAdminReviewedAmount - 3)) && ($mod.iAdminreviewedPosition !== 0)) {
        $mod.iAdminreviewedPosition += 1;
        this.DisplayAdminReviewed();
      };
    };
    this.btnSDeliveriesNextClick = function (Sender) {
      if (($mod.iDeliveriesPosition + 1) < ($mod.iDeliveriesAmount - 3)) {
        $mod.iDeliveriesPosition += 1;
        this.DisplayDeliveries();
      };
    };
    this.btnSDeliveriesPreviousClick = function (Sender) {
      if (($mod.iDeliveriesPosition - 1) > 0) {
        $mod.iDeliveriesPosition -= 1;
        this.DisplayDeliveries();
      };
    };
    this.edtLIUsernameKeyDown = async function (Sender, Key, Shift) {
      if (Key.get() === 13) {
        (await this.lblLILogin.OnClick(this.lblLILogin));
      };
    };
    this.btnSRView2Click = async function (Sender) {
      (await this.ViewProduct($mod.arrDRecentPID[($mod.iRecentPosition + 1) - 1]));
    };
    this.btnSRView3Click = async function (Sender) {
      (await this.ViewProduct($mod.arrDRecentPID[($mod.iRecentPosition + 2) - 1]));
    };
    this.btnSRView4Click = async function (Sender) {
      (await this.ViewProduct($mod.arrDRecentPID[($mod.iRecentPosition + 3) - 1]));
    };
    this.imgBack9Click = async function (Sender) {
      if ($mod.tsPreviousPage === this.tsShop) {
        (await this.Displayshop());
        this.pcMain.SetActivePage($mod.tsPreviousPage);
      } else if ($mod.tsPreviousPage === this.tsListProducts) {
        (await this.StorelistedProducts("All products","ItemName","ASC"));
        $mod.iListPosition = 1;
        (await this.DisplayListedProducts($mod.iListPosition));
        this.pcMain.SetActivePage(this.tsListProducts);
      } else if ($mod.tsPreviousPage === this.tsTransactions) {
        this.StoreAllTransactions();
        $mod.iTOrderposition = 1;
        $mod.iTDeliveryposition = 1;
        $mod.iTTransactionPosition = 1;
        this.ViewOrders($mod.iTOrderposition);
        this.ViewDeliveries($mod.iTDeliveryposition);
        this.viewTransactions($mod.iTTransactionPosition);
        this.pcMain.SetActivePage(this.tsTransactions);
      };
    };
    this.scrlbxVPInfoMouseWheelDown = function (Sender, Shift, MousePos, Handled) {
      if ($mod.bInDescription === false) {
        this.scrlbxVPInfo.VertScrollBar.SetP(this.scrlbxVPInfo.VertScrollBar.GetP() + 20);
      };
    };
    this.scrlbxVPInfoMouseWheelUp = function (Sender, Shift, MousePos, Handled) {
      if ($mod.bInDescription === false) {
        this.scrlbxVPInfo.VertScrollBar.SetP(this.scrlbxVPInfo.VertScrollBar.GetP() - 20);
      };
    };
    this.btnSAView1Click = async function (Sender) {
      (await this.ViewProduct($mod.arrDAdminReviewedPID[$mod.iAdminreviewedPosition - 1]));
    };
    this.btnSAView2Click = async function (Sender) {
      (await this.ViewProduct($mod.arrDAdminReviewedPID[($mod.iAdminreviewedPosition + 1) - 1]));
    };
    this.btnSAView3Click = async function (Sender) {
      (await this.ViewProduct($mod.arrDAdminReviewedPID[($mod.iAdminreviewedPosition + 2) - 1]));
    };
    this.btnSAView4Click = async function (Sender) {
      (await this.ViewProduct($mod.arrDAdminReviewedPID[($mod.iAdminreviewedPosition + 3) - 1]));
    };
    this.btnSDView1Click = async function (Sender) {
      (await this.ViewProduct($mod.arrDDeliveryPID[$mod.iDeliveriesPosition - 1]));
    };
    this.btnSDView2Click = async function (Sender) {
      (await this.ViewProduct($mod.arrDDeliveryPID[($mod.iDeliveriesPosition + 1) - 1]));
    };
    this.btnSDView3Click = async function (Sender) {
      (await this.ViewProduct($mod.arrDDeliveryPID[($mod.iDeliveriesPosition + 2) - 1]));
    };
    this.btnSDView4Click = async function (Sender) {
      (await this.ViewProduct($mod.arrDDeliveryPID[($mod.iDeliveriesPosition + 3) - 1]));
    };
    this.btnSUShowHideClick = function (Sender) {
      if (this.edtSUPassword.GetPasswordChar() === "*") {
        this.btnSUShowHide.Glyph.LoadFromFile("Hide.bmp");
        this.edtSUPassword.SetPasswordChar("\x00");
      } else {
        this.btnSUShowHide.Glyph.LoadFromFile("Show.bmp");
        this.edtSUPassword.SetPasswordChar("*");
      };
    };
    this.btnSUConfShowHideClick = function (Sender) {
      if (this.edtSUConfPassword.GetPasswordChar() === "*") {
        this.btnSUConfShowHide.Glyph.LoadFromFile("Hide.bmp");
        this.edtSUConfPassword.SetPasswordChar("\x00");
      } else {
        this.btnSUConfShowHide.Glyph.LoadFromFile("Show.bmp");
        this.edtSUConfPassword.SetPasswordChar("*");
      };
    };
    this.btnVPReviews1Click = async function (Sender) {
      (await pas.Reviews_u.frmReviews.ShowModal());
    };
    this.btnLPDisplayClick = async function (Sender) {
      var sCategory = "";
      var sSortBy = "";
      var sSortType = "";
      if (this.cbxLPCategory.GetIdx() === -1) {
        (await pas["Vcl.Dialogs"].ShowMessage("Choose a category to filter by"));
        return;
      };
      if (this.cbxLPSortBy.GetIdx() === -1) {
        (await pas["Vcl.Dialogs"].ShowMessage("Choose a category to sort by"));
        return;
      };
      if (this.rgpLPSortType.GetIdx() === -1) {
        (await pas["Vcl.Dialogs"].ShowMessage("Choose how the products should be sorted"));
        return;
      };
      var $tmp = this.cbxLPCategory.GetIdx();
      if ($tmp === 0) {
        sCategory = "All Products"}
       else if ($tmp === 1) {
        sCategory = "Wishlist"}
       else if ($tmp === 2) {
        sCategory = "My Products"}
       else if ($tmp === 3) {
        sCategory = "Admin-Reviewed Products"}
       else if ($tmp === 4) sCategory = "Price Range";
      var $tmp1 = this.cbxLPSortBy.GetIdx();
      if ($tmp1 === 0) {
        sSortBy = "Sold"}
       else if ($tmp1 === 1) {
        sSortBy = "ProductID"}
       else if ($tmp1 === 2) {
        sSortBy = "ItemName"}
       else if ($tmp1 === 3) {
        sSortBy = "Price"}
       else if ($tmp1 === 4) sSortBy = "DeliveryTime";
      if ((sSortBy !== "ProductID") && (sSortBy !== "Sold")) {
        var $tmp2 = this.rgpLPSortType.GetIdx();
        if ($tmp2 === 0) {
          sSortType = "ASC"}
         else if ($tmp2 === 1) sSortType = "DESC";
      } else {
        var $tmp3 = this.rgpLPSortType.GetIdx();
        if ($tmp3 === 0) {
          sSortType = "DESC"}
         else if ($tmp3 === 1) sSortType = "ASC";
      };
      if (this.sedLPMoreThan.GetV() > this.sedLPLessThan.GetV()) {
        (await pas["Vcl.Dialogs"].ShowMessage("Correct the Price ranges"));
        return;
      };
      (await this.StorelistedProducts(sCategory,sSortBy,sSortType));
      $mod.iListPosition = 1;
      (await this.DisplayListedProducts($mod.iListPosition));
      this.cbxLPSortBy.SetEnabled(true);
      this.cbxLPSortBy.SetHint("");
      this.rgpLPSortType.SetEnabled(true);
      this.rgpLPSortType.SetHint("");
    };
    this.lblWCProductsClick = async function (Sender) {
      (await this.StorelistedProducts("My Products","ProductID","DESC"));
      (await this.DisplayListedProducts(1));
      $mod.iListPosition = 1;
      this.cbxLPSortBy.SetIdx(-1);
      this.rgpLPSortType.SetIdx(-1);
      this.cbxLPCategory.SetIdx(-1);
      $mod.tsPreviousPage = this.pcMain.FPage;
      this.pcMain.SetActivePage(this.tsListProducts);
    };
    this.btnLPNextClick = async function (Sender) {
      this.btnLPFirst.SetEnabled(false);
      this.btnLPPrior.SetEnabled(false);
      this.btnLPNext.SetEnabled(false);
      this.btnLPLast.SetEnabled(false);
      this.btnLPFirst.Refresh();
      this.btnLPNext.Refresh();
      this.btnLPLast.Refresh();
      this.btnLPPrior.Refresh();
      if (($mod.iListPosition + 1) < ($mod.iAmountToList - 2)) {
        $mod.iListPosition += 1;
        (await this.DisplayListedProducts($mod.iListPosition));
      };
      this.tmrReEnabled.SetEnabled(true);
    };
    this.btnLPPriorClick = async function (Sender) {
      this.btnLPFirst.SetEnabled(false);
      this.btnLPPrior.SetEnabled(false);
      this.btnLPNext.SetEnabled(false);
      this.btnLPLast.SetEnabled(false);
      this.btnLPFirst.Refresh();
      this.btnLPNext.Refresh();
      this.btnLPLast.Refresh();
      this.btnLPPrior.Refresh();
      if (($mod.iListPosition - 1) > 0) {
        $mod.iListPosition -= 1;
        (await this.DisplayListedProducts($mod.iListPosition));
      };
      this.tmrReEnabled.SetEnabled(true);
    };
    this.btnLPFirstClick = async function (Sender) {
      this.btnLPFirst.SetEnabled(false);
      this.btnLPPrior.SetEnabled(false);
      this.btnLPNext.SetEnabled(false);
      this.btnLPLast.SetEnabled(false);
      this.btnLPFirst.Refresh();
      this.btnLPNext.Refresh();
      this.btnLPLast.Refresh();
      this.btnLPPrior.Refresh();
      $mod.iListPosition = 1;
      (await this.DisplayListedProducts($mod.iListPosition));
      this.tmrReEnabled.SetEnabled(true);
    };
    this.btnLPLastClick = async function (Sender) {
      this.btnLPFirst.SetEnabled(false);
      this.btnLPPrior.SetEnabled(false);
      this.btnLPNext.SetEnabled(false);
      this.btnLPLast.SetEnabled(false);
      this.btnLPFirst.Refresh();
      this.btnLPNext.Refresh();
      this.btnLPLast.Refresh();
      this.btnLPPrior.Refresh();
      if ($mod.iAmountToList >= 4) $mod.iListPosition = $mod.iAmountToList - 3;
      if ($mod.iAmountToList === 3) $mod.iListPosition = $mod.iAmountToList - 2;
      if ($mod.iAmountToList === 2) $mod.iListPosition = $mod.iAmountToList - 1;
      if ($mod.iAmountToList === 1) $mod.iListPosition = $mod.iAmountToList;
      (await this.DisplayListedProducts($mod.iListPosition));
      this.tmrReEnabled.SetEnabled(true);
    };
    this.btnLPSearchClick = async function (Sender) {
      if (this.edtLPSearch.GetText() === "") {
        (await pas["Vcl.Dialogs"].ShowMessage("Please enter the product you would like to search for"));
        return;
      };
      (await this.StorelistedProducts("Search",this.edtLPSearch.GetText(),"ASC"));
      (await this.DisplayListedProducts(1));
      $mod.iListPosition = 1;
      this.cbxLPSortBy.SetIdx(-1);
      this.rgpLPSortType.SetIdx(-1);
      this.cbxLPCategory.SetIdx(-1);
    };
    this.edtLPSearchKeyDown = async function (Sender, Key, Shift) {
      if (Key.get() === 13) {
        (await this.btnLPSearch.Click());
      };
    };
    this.btnLPView1Click = async function (Sender) {
      $mod.tsPreviousPage = this.tsListProducts;
      (await this.ViewProduct($mod.arrLPKey[$mod.iListPosition - 1]));
    };
    this.btnLPView2Click = async function (Sender) {
      $mod.tsPreviousPage = this.tsListProducts;
      (await this.ViewProduct($mod.arrLPKey[($mod.iListPosition + 1) - 1]));
    };
    this.btnLPView3Click = async function (Sender) {
      $mod.tsPreviousPage = this.tsListProducts;
      (await this.ViewProduct($mod.arrLPKey[($mod.iListPosition + 2) - 1]));
    };
    this.btnLPView4Click = async function (Sender) {
      $mod.tsPreviousPage = this.tsListProducts;
      (await this.ViewProduct($mod.arrLPKey[($mod.iListPosition + 3) - 1]));
    };
    this.memVPDescriptionMouseEnter = function (Sender) {
      $mod.bInDescription = true;
    };
    this.memVPDescriptionMouseLeave = function (Sender) {
      $mod.bInDescription = false;
    };
    this.tmrReEnabledTimer = function (Sender) {
      this.btnLPFirst.SetEnabled(true);
      this.btnLPPrior.SetEnabled(true);
      this.btnLPLast.SetEnabled(true);
      this.btnLPNext.SetEnabled(true);
      this.tmrReEnabled.SetEnabled(false);
    };
    this.imgLPBackClick = function (Sender) {
      if ($mod.sCurrentUserType === "U") {
        this.pcMain.SetActivePage(this.tsWelcome)}
       else this.pcMain.SetActivePage(this.tsAdminWelcome);
    };
    this.btnATSRemovePictureClick = function (Sender) {
      this.imgATSProductLogo.FPicture.LoadFromFile("ProductLogos\\NoLogo.png");
    };
    this.imgPBackClick = function (Sender) {
      this.pcMain.SetActivePage(this.tsWelcome);
    };
    this.imgSBackClick = function (Sender) {
      this.pcMain.SetActivePage(this.tsWelcome);
    };
    this.sedPAddBalanceChange = function (Sender) {
      var ipos = 0;
      var iCurrentprice = 0;
      var iNewPrice = 0;
      ipos = pas.System.Pos(" ",this.lblPCurrentBalance.GetCaption());
      iCurrentprice = pas["System.SysUtils"].StrToInt(pas.System.Copy(this.lblPCurrentBalance.GetCaption(),1,ipos - 1));
      iNewPrice = iCurrentprice + this.sedPAddBalance.GetV();
      this.lblPNewBalance.SetCaption(pas["System.SysUtils"].IntToStr(iNewPrice) + " Points");
    };
    this.btnPAddPointsClick = async function (Sender) {
      var iResponse = 0;
      var bflag = false;
      var iAmountToChange = 0;
      iResponse = (await pas["Vcl.Dialogs"].MessageDlg("Are you sure you want to add this amount to your balance?",pas["Vcl.Dialogs"].TMsgDlgType.mtConfirmation,rtl.createSet(pas["Vcl.Dialogs"].TMsgDlgBtn.mbYes,pas["Vcl.Dialogs"].TMsgDlgBtn.mbNo),0));
      if (iResponse === 6) {
        iAmountToChange = this.sedPAddBalance.GetV();
        this.SwitchToUsers();
        this.adoMain.First();
        bflag = false;
        while (!this.adoMain.GetEof() && (bflag === false)) {
          if (this.adoMain.GetStr("UserID") === $mod.sCurrentUserKey) {
            this.adoMain.Edit();
            this.adoMain.SetValue("StorePoints",this.adoMain.GetInt("StorePOints") + iAmountToChange);
            this.adoMain.Post();
            this.lblPCurrentBalance.SetCaption(pas["System.SysUtils"].IntToStr(this.adoMain.GetInt("Storepoints")) + " Points");
            this.sedPAddBalance.SetV(0);
            this.lblPNewBalance.SetCaption(this.lblPCurrentBalance.GetCaption());
            bflag = true;
          } else this.adoMain.Next();
        };
      };
    };
    this.lblPTransactionsClick = function (Sender) {
      this.StoreAllTransactions();
      $mod.iTDeliveryposition = 1;
      $mod.iTOrderposition = 1;
      $mod.iTTransactionPosition = 1;
      this.ViewOrders($mod.iTOrderposition);
      this.ViewDeliveries($mod.iTDeliveryposition);
      this.viewTransactions($mod.iTTransactionPosition);
      $mod.tsPreviousPage = this.pcMain.FPage;
      this.pcMain.SetActivePage(this.tsTransactions);
    };
    this.imgBack6Click = function (Sender) {
      this.pcMain.SetActivePage(this.tsProfile);
    };
    this.btnOrdersDownClick = function (Sender) {
      if (($mod.iTOrderposition + 1) < ($mod.iTOrderAmount - 1)) {
        $mod.iTOrderposition += 1;
        this.ViewOrders($mod.iTOrderposition);
      };
    };
    this.btnOrdersUpClick = function (Sender) {
      if (($mod.iTOrderposition - 1) > 0) {
        $mod.iTOrderposition -= 1;
        this.ViewOrders($mod.iTOrderposition);
      };
    };
    this.btnDeliveriesUpClick = function (Sender) {
      if (($mod.iTDeliveryposition - 1) > 0) {
        $mod.iTDeliveryposition -= 1;
        this.ViewDeliveries($mod.iTDeliveryposition);
      };
    };
    this.btnDeliveriesDownClick = function (Sender) {
      if (($mod.iTDeliveryposition + 1) < ($mod.iTDeliveryAmount - 1)) {
        $mod.iTDeliveryposition += 1;
        this.ViewDeliveries($mod.iTDeliveryposition);
      };
    };
    this.btnTransactionsUpClick = function (Sender) {
      if (($mod.iTTransactionPosition - 1) > 0) {
        $mod.iTTransactionPosition -= 1;
        this.viewTransactions($mod.iTTransactionPosition);
      };
    };
    this.btnTransactionsDownClick = function (Sender) {
      if (($mod.iTTransactionPosition + 1) < ($mod.iTtransactionsAmount - 1)) {
        $mod.iTTransactionPosition += 1;
        this.viewTransactions($mod.iTTransactionPosition);
      };
    };
    this.btnTOrdersCancel1Click = async function (Sender) {
      var iNewStock = 0;
      var iResponse = 0;
      var bflag = false;
      iResponse = (await pas["Vcl.Dialogs"].MessageDlg("Are you sure you want to cancel this order?",pas["Vcl.Dialogs"].TMsgDlgType.mtConfirmation,rtl.createSet(pas["Vcl.Dialogs"].TMsgDlgBtn.mbYes,pas["Vcl.Dialogs"].TMsgDlgBtn.mbNo),0));
      if (iResponse === 6) {
        this.SwitchToTransactions();
        bflag = false;
        while (!this.adoMain.GetEof() && (bflag === false)) {
          if (this.adoMain.GetStr("TransactionID") === $mod.arrOTransactionID[$mod.iTOrderposition - 1]) {
            this.adoMain.Edit();
            this.adoMain.SetValue("TransactionStatus","Cancelled");
            this.adoMain.Post();
            bflag = true;
          } else this.adoMain.Next();
        };
        this.SwitchToProducts();
        bflag = false;
        this.adoMain.First();
        while (!this.adoMain.GetEof() && (bflag === false)) {
          if (this.adoMain.GetStr("ProductID") === $mod.arrOProductID[$mod.iTOrderposition - 1]) {
            iNewStock = this.adoMain.GetInt("Stock") + 1;
            this.adoMain.Edit();
            this.adoMain.SetValue("Stock",iNewStock);
            this.adoMain.Post();
            bflag = true;
          } else this.adoMain.Next();
        };
        this.StoreAllTransactions();
        this.ViewOrders($mod.iTOrderposition);
      };
    };
    this.btnTOrdersCancel2Click = async function (Sender) {
      var iNewStock = 0;
      var iResponse = 0;
      var bflag = false;
      iResponse = (await pas["Vcl.Dialogs"].MessageDlg("Are you sure you want to cancel this order?",pas["Vcl.Dialogs"].TMsgDlgType.mtConfirmation,rtl.createSet(pas["Vcl.Dialogs"].TMsgDlgBtn.mbYes,pas["Vcl.Dialogs"].TMsgDlgBtn.mbNo),0));
      if (iResponse === 6) {
        this.SwitchToTransactions();
        bflag = false;
        while (!this.adoMain.GetEof() && (bflag === false)) {
          if (this.adoMain.GetStr("TransactionID") === $mod.arrOTransactionID[($mod.iTOrderposition + 1) - 1]) {
            this.adoMain.Edit();
            this.adoMain.SetValue("TransactionStatus","Cancelled");
            this.adoMain.Post();
            bflag = true;
          } else this.adoMain.Next();
        };
        this.SwitchToProducts();
        bflag = false;
        this.adoMain.First();
        while (!this.adoMain.GetEof() && (bflag === false)) {
          if (this.adoMain.GetStr("ProductID") === $mod.arrOProductID[($mod.iTOrderposition + 1) - 1]) {
            iNewStock = this.adoMain.GetInt("Stock") + 1;
            this.adoMain.Edit();
            this.adoMain.SetValue("Stock",iNewStock);
            this.adoMain.Post();
            bflag = true;
          } else this.adoMain.Next();
        };
        this.StoreAllTransactions();
        this.ViewOrders($mod.iTOrderposition);
      };
    };
    this.btnTOrdersCancel3Click = async function (Sender) {
      var iNewStock = 0;
      var iResponse = 0;
      var bflag = false;
      iResponse = (await pas["Vcl.Dialogs"].MessageDlg("Are you sure you want to cancel this order?",pas["Vcl.Dialogs"].TMsgDlgType.mtConfirmation,rtl.createSet(pas["Vcl.Dialogs"].TMsgDlgBtn.mbYes,pas["Vcl.Dialogs"].TMsgDlgBtn.mbNo),0));
      if (iResponse === 6) {
        this.SwitchToTransactions();
        bflag = false;
        while (!this.adoMain.GetEof() && (bflag === false)) {
          if (this.adoMain.GetStr("TransactionID") === $mod.arrOTransactionID[($mod.iTOrderposition + 2) - 1]) {
            this.adoMain.Edit();
            this.adoMain.SetValue("TransactionStatus","Cancelled");
            this.adoMain.Post();
            bflag = true;
          } else this.adoMain.Next();
        };
        this.SwitchToProducts();
        bflag = false;
        this.adoMain.First();
        while (!this.adoMain.GetEof() && (bflag === false)) {
          if (this.adoMain.GetStr("ProductID") === $mod.arrOProductID[($mod.iTOrderposition + 2) - 1]) {
            iNewStock = this.adoMain.GetInt("Stock") + 1;
            this.adoMain.Edit();
            this.adoMain.SetValue("Stock",iNewStock);
            this.adoMain.Post();
            bflag = true;
          } else this.adoMain.Next();
        };
        this.StoreAllTransactions();
        this.ViewOrders($mod.iTOrderposition);
      };
    };
    this.edtDeliveriesPassword3KeyDown = async function (Sender, Key, Shift) {
      if (Key.get() === 13) (await this.btnDeliveriesConfirm3.Click());
    };
    this.edtDeliveriesPassword2KeyDown = async function (Sender, Key, Shift) {
      if (Key.get() === 13) (await this.btnDeliveriesConfirm2.Click());
    };
    this.edtDeliveriesPassword1KeyDown = async function (Sender, Key, Shift) {
      if (Key.get() === 13) (await this.btnDeliveriesConfirm1.Click());
    };
    this.btnDeliveriesConfirm1Click = async function (Sender) {
      var iPrice = 0;
      var sBuyerID = "";
      var sSellerID = "";
      var bflag = false;
      var iCurrentBalance = 0;
      var iCurrentSold = 0;
      if (this.edtDeliveriesPassword1.GetText() === $mod.arrDPassword[$mod.iTDeliveryposition - 1]) {
        this.SwitchToTransactions();
        this.adoMain.First();
        bflag = false;
        while (!this.adoMain.GetEof() && (bflag === false)) {
          if (this.adoMain.GetStr("TransactionID") === $mod.arrDTransactionID[$mod.iTDeliveryposition - 1]) {
            sBuyerID = this.adoMain.GetStr("BuyerID");
            sSellerID = this.adoMain.GetStr("SellerID");
            this.adoMain.Edit();
            this.adoMain.SetValue("TransactionStatus","Successful");
            this.adoMain.SetValue("DateOfPickup",pas["System.SysUtils"].Date());
            this.adoMain.Post();
            bflag = true;
          } else this.adoMain.Next();
        };
        this.SwitchToProducts();
        this.adoMain.First();
        bflag = false;
        while (!this.adoMain.GetEof() && (bflag === false)) {
          if (this.adoMain.GetStr("ProductID") === $mod.arrDproductID[$mod.iTDeliveryposition - 1]) {
            iPrice = this.adoMain.GetInt("Price");
            bflag = true;
            iCurrentSold = this.adoMain.GetInt("Sold");
            this.adoMain.Edit();
            this.adoMain.SetValue("Sold",iCurrentSold + 1);
            this.adoMain.Post();
          } else this.adoMain.Next();
        };
        this.SwitchToUsers();
        this.adoMain.First();
        while (!this.adoMain.GetEof()) {
          if (this.adoMain.GetStr("UserID") === sBuyerID) {
            iCurrentBalance = this.adoMain.GetInt("Storepoints");
            this.adoMain.Edit();
            this.adoMain.SetValue("Storepoints",iCurrentBalance - iPrice);
            this.adoMain.Post();
          };
          if (this.adoMain.GetStr("UseriD") === sSellerID) {
            iCurrentBalance = this.adoMain.GetInt("Storepoints");
            this.adoMain.Edit();
            this.adoMain.SetValue("Storepoints",iCurrentBalance + iPrice);
            this.adoMain.Post();
          };
          this.adoMain.Next();
        };
        (await pas["Vcl.Dialogs"].ShowMessage("Transaction successful"));
        this.StoreAllTransactions();
        this.ViewDeliveries($mod.iTDeliveryposition);
        $mod.iTTransactionPosition = 1;
        this.viewTransactions($mod.iTTransactionPosition);
      } else (await pas["Vcl.Dialogs"].ShowMessage("Incorrrect Password"));
    };
    this.btnDeliveriesConfirm2Click = async function (Sender) {
      var iPrice = 0;
      var sBuyerID = "";
      var sSellerID = "";
      var bflag = false;
      var iCurrentBalance = 0;
      var iCurrentSold = 0;
      if (this.edtDeliveriesPassword2.GetText() === $mod.arrDPassword[($mod.iTDeliveryposition + 1) - 1]) {
        this.SwitchToTransactions();
        this.adoMain.First();
        bflag = false;
        while (!this.adoMain.GetEof() && (bflag === false)) {
          if (this.adoMain.GetStr("TransactionID") === $mod.arrDTransactionID[($mod.iTDeliveryposition + 1) - 1]) {
            sBuyerID = this.adoMain.GetStr("BuyerID");
            sSellerID = this.adoMain.GetStr("SellerID");
            this.adoMain.Edit();
            this.adoMain.SetValue("TransactionStatus","Successful");
            this.adoMain.SetValue("DateOfPickup",pas["System.SysUtils"].Date());
            this.adoMain.Post();
            bflag = true;
          } else this.adoMain.Next();
        };
        this.SwitchToProducts();
        this.adoMain.First();
        bflag = false;
        while (!this.adoMain.GetEof() && (bflag === false)) {
          if (this.adoMain.GetStr("ProductID") === $mod.arrDproductID[($mod.iTDeliveryposition + 1) - 1]) {
            iPrice = this.adoMain.GetInt("Price");
            bflag = true;
            iCurrentSold = this.adoMain.GetInt("Sold");
            this.adoMain.Edit();
            this.adoMain.SetValue("Sold",iCurrentSold + 1);
            this.adoMain.Post();
          } else this.adoMain.Next();
        };
        this.SwitchToUsers();
        this.adoMain.First();
        while (!this.adoMain.GetEof()) {
          if (this.adoMain.GetStr("UserID") === sBuyerID) {
            iCurrentBalance = this.adoMain.GetInt("Storepoints");
            this.adoMain.Edit();
            this.adoMain.SetValue("Storepoints",iCurrentBalance - iPrice);
            this.adoMain.Post();
          };
          if (this.adoMain.GetStr("UseriD") === sSellerID) {
            iCurrentBalance = this.adoMain.GetInt("Storepoints");
            this.adoMain.Edit();
            this.adoMain.SetValue("Storepoints",iCurrentBalance + iPrice);
            this.adoMain.Post();
          };
          this.adoMain.Next();
        };
        (await pas["Vcl.Dialogs"].ShowMessage("Transaction successful"));
        this.StoreAllTransactions();
        this.ViewDeliveries($mod.iTDeliveryposition);
        $mod.iTTransactionPosition = 1;
        this.viewTransactions($mod.iTTransactionPosition);
      } else (await pas["Vcl.Dialogs"].ShowMessage("Incorrrect Password"));
    };
    this.btnDeliveriesConfirm3Click = async function (Sender) {
      var iPrice = 0;
      var sBuyerID = "";
      var sSellerID = "";
      var bflag = false;
      var iCurrentBalance = 0;
      var iCurrentSold = 0;
      if (this.edtDeliveriesPassword3.GetText() === $mod.arrDPassword[($mod.iTDeliveryposition + 2) - 1]) {
        this.SwitchToTransactions();
        this.adoMain.First();
        bflag = false;
        while (!this.adoMain.GetEof() && (bflag === false)) {
          if (this.adoMain.GetStr("TransactionID") === $mod.arrDTransactionID[($mod.iTDeliveryposition + 2) - 1]) {
            sBuyerID = this.adoMain.GetStr("BuyerID");
            sSellerID = this.adoMain.GetStr("SellerID");
            this.adoMain.Edit();
            this.adoMain.SetValue("TransactionStatus","Successful");
            this.adoMain.SetValue("DateOfPickup",pas["System.SysUtils"].Date());
            this.adoMain.Post();
            bflag = true;
          } else this.adoMain.Next();
        };
        this.SwitchToProducts();
        this.adoMain.First();
        bflag = false;
        while (!this.adoMain.GetEof() && (bflag === false)) {
          if (this.adoMain.GetStr("ProductID") === $mod.arrDproductID[($mod.iTDeliveryposition + 2) - 1]) {
            iPrice = this.adoMain.GetInt("Price");
            bflag = true;
            iCurrentSold = this.adoMain.GetInt("Sold");
            this.adoMain.Edit();
            this.adoMain.SetValue("Sold",iCurrentSold + 1);
            this.adoMain.Post();
          } else this.adoMain.Next();
        };
        this.SwitchToUsers();
        this.adoMain.First();
        while (!this.adoMain.GetEof()) {
          if (this.adoMain.GetStr("UserID") === sBuyerID) {
            iCurrentBalance = this.adoMain.GetInt("Storepoints");
            this.adoMain.Edit();
            this.adoMain.SetValue("Storepoints",iCurrentBalance - iPrice);
            this.adoMain.Post();
          };
          if (this.adoMain.GetStr("UseriD") === sSellerID) {
            iCurrentBalance = this.adoMain.GetInt("Storepoints");
            this.adoMain.Edit();
            this.adoMain.SetValue("Storepoints",iCurrentBalance + iPrice);
            this.adoMain.Post();
          };
          this.adoMain.Next();
        };
        (await pas["Vcl.Dialogs"].ShowMessage("Transaction successful"));
        this.StoreAllTransactions();
        this.ViewDeliveries($mod.iTDeliveryposition);
        $mod.iTTransactionPosition = 1;
        this.viewTransactions($mod.iTTransactionPosition);
      } else (await pas["Vcl.Dialogs"].ShowMessage("Incorrrect Password"));
    };
    this.imgATSBackClick = async function (Sender) {
      if ($mod.tsPreviousPage === this.tsShop) {
        (await this.Displayshop());
        this.pcMain.SetActivePage(this.tsShop);
      } else if ($mod.tsPreviousPage === this.tsListProducts) {
        (await this.StorelistedProducts("All products","ItemName","ASC"));
        $mod.iListPosition = 1;
        (await this.DisplayListedProducts($mod.iListPosition));
        this.pcMain.SetActivePage(this.tsListProducts);
      };
    };
    this.imgTOrdersLogo1Click = async function (Sender) {
      $mod.tsPreviousPage = this.pcMain.FPage;
      (await this.ViewProduct($mod.arrOProductID[$mod.iTOrderposition - 1]));
    };
    this.lblTOrdersName1Click = async function (Sender) {
      if (this.pnlTOrders1None.GetVisible() === false) {
        $mod.tsPreviousPage = this.pcMain.FPage;
        (await this.ViewProduct($mod.arrOProductID[$mod.iTOrderposition - 1]));
      };
    };
    this.imgTOrdersLogo2Click = async function (Sender) {
      $mod.tsPreviousPage = this.pcMain.FPage;
      (await this.ViewProduct($mod.arrOProductID[($mod.iTOrderposition + 1) - 1]));
    };
    this.lblTOrdersName2Click = async function (Sender) {
      if (this.pnlTOrders2None.GetVisible() === false) {
        $mod.tsPreviousPage = this.pcMain.FPage;
        (await this.ViewProduct($mod.arrOProductID[($mod.iTOrderposition + 1) - 1]));
      };
    };
    this.imgTOrdersLogo3Click = async function (Sender) {
      $mod.tsPreviousPage = this.pcMain.FPage;
      (await this.ViewProduct($mod.arrOProductID[($mod.iTOrderposition + 2) - 1]));
    };
    this.lblTOrdersName3Click = async function (Sender) {
      if (this.pnlTOrders3None.GetVisible() === false) {
        $mod.tsPreviousPage = this.pcMain.FPage;
        (await this.ViewProduct($mod.arrOProductID[($mod.iTOrderposition + 2) - 1]));
      };
    };
    this.pnlTDeliveries3Click = async function (Sender) {
      if (this.pnlTDeliveries3None.GetVisible() === false) {
        $mod.tsPreviousPage = this.pcMain.FPage;
        (await this.ViewProduct($mod.arrDproductID[($mod.iTDeliveryposition + 2) - 1]));
      };
    };
    this.pnlTDeliveries1Click = async function (Sender) {
      if (this.pnlTDeliveries1None.GetVisible() === false) {
        $mod.tsPreviousPage = this.pcMain.FPage;
        (await this.ViewProduct($mod.arrDproductID[$mod.iTDeliveryposition - 1]));
      };
    };
    this.lblTDeliveriesName3Click = async function (Sender) {
      if (this.pnlTDeliveries3None.GetVisible() === false) {
        $mod.tsPreviousPage = this.pcMain.FPage;
        (await this.ViewProduct($mod.arrDproductID[($mod.iTDeliveryposition + 2) - 1]));
      };
    };
    this.pnlTDeliveries2Click = async function (Sender) {
      if (this.pnlTDeliveries2None.GetVisible() === false) {
        $mod.tsPreviousPage = this.pcMain.FPage;
        (await this.ViewProduct($mod.arrDproductID[($mod.iTDeliveryposition + 1) - 1]));
      };
    };
    this.lblTDeliveriesName2Click = async function (Sender) {
      if (this.pnlTDeliveries2None.GetVisible() === false) {
        $mod.tsPreviousPage = this.pcMain.FPage;
        (await this.ViewProduct($mod.arrDproductID[($mod.iTDeliveryposition + 1) - 1]));
      };
    };
    this.lblTDeliveriesName1Click = async function (Sender) {
      if (this.pnlTDeliveries1None.GetVisible() === false) {
        $mod.tsPreviousPage = this.pcMain.FPage;
        (await this.ViewProduct($mod.arrDproductID[$mod.iTDeliveryposition - 1]));
      };
    };
    this.pnlTOrders1Click = async function (Sender) {
      if (this.pnlTOrders1None.GetVisible() === false) {
        $mod.tsPreviousPage = this.pcMain.FPage;
        (await this.ViewProduct($mod.arrOProductID[$mod.iTOrderposition - 1]));
      };
    };
    this.pnlTOrders2Click = async function (Sender) {
      if (this.pnlTOrders2None.GetVisible() === false) {
        $mod.tsPreviousPage = this.pcMain.FPage;
        (await this.ViewProduct($mod.arrOProductID[($mod.iTOrderposition + 1) - 1]));
      };
    };
    this.pnlTOrders3Click = async function (Sender) {
      if (this.pnlTOrders3None.GetVisible() === false) {
        $mod.tsPreviousPage = this.pcMain.FPage;
        (await this.ViewProduct($mod.arrOProductID[($mod.iTOrderposition + 2) - 1]));
      };
    };
    this.pcMainChange = function (Sender) {
      $mod.tsPreviousPage = this.pcMain.FPage;
    };
    this.tsShopExit = function (Sender) {
      var i = 0;
      $mod.tsPreviousPage = this.tsShop;
      for (var $l = 1, $end = $mod.iRecentAmount; $l <= $end; $l++) {
        i = $l;
        $mod.arrDRecentPID[i - 1] = "";
        $mod.arrDRecentPPrice[i - 1] = 0;
        $mod.arrDRecentPName[i - 1] = "";
      };
      for (var $l1 = 1, $end1 = $mod.iDeliveriesAmount; $l1 <= $end1; $l1++) {
        i = $l1;
        $mod.arrDDeliveryPID[i - 1] = "";
        $mod.arrDDeliveryPPrice[i - 1] = 0;
        $mod.arrDDeliveryPName[i - 1] = "";
      };
      for (var $l2 = 1, $end2 = $mod.iAdminReviewedAmount; $l2 <= $end2; $l2++) {
        i = $l2;
        $mod.arrDAdminReviewedPID[i - 1] = "";
        $mod.arrDAdminReviewedPPrice[i - 1] = 0;
        $mod.arrDAdminReviewedPName[i - 1] = "";
      };
      $mod.iDeliveriesAmount = 0;
      $mod.iRecentAmount = 0;
      $mod.iAdminReviewedAmount = 0;
      $mod.iDeliveriesPosition = 1;
      $mod.iRecentPosition = 1;
      $mod.iAdminreviewedPosition = 1;
    };
    this.tsWelcomeExit = function (Sender) {
      $mod.tsPreviousPage = this.tsWelcome;
    };
    this.tsProfileExit = function (Sender) {
      this.qryMain.SetActive(false);
      $mod.tsPreviousPage = this.pcMain.FPage;
    };
    this.edtATSProductNameChange = function (Sender) {
      var iPosition = 0;
      var sword = "";
      sword = rtl.as(Sender,pas["Vcl.StdCtrls"].TEdit).GetText();
      iPosition = rtl.as(Sender,pas["Vcl.StdCtrls"].TEdit).GetSelStart();
      if (!(sword.charCodeAt(iPosition - 1) in rtl.createSet(null,97,122,null,65,90,95,45,null,48,57,32))) {
        pas.System.Delete({get: function () {
            return sword;
          }, set: function (v) {
            sword = v;
          }},iPosition,1);
        rtl.as(Sender,pas["Vcl.StdCtrls"].TEdit).SetText(sword);
        rtl.as(Sender,pas["Vcl.StdCtrls"].TEdit).SetSelStart(iPosition - 1);
      };
    };
    this.btnSRWishlist1Click = async function (Sender) {
      var iResponse = 0;
      if (this.btnSRWishlist1.GetCaption().charAt(0) === "+") {
        iResponse = (await pas["Vcl.Dialogs"].MessageDlg("Are you sure you want to add this product to your wishlist?",pas["Vcl.Dialogs"].TMsgDlgType.mtConfirmation,rtl.createSet(pas["Vcl.Dialogs"].TMsgDlgBtn.mbYes,pas["Vcl.Dialogs"].TMsgDlgBtn.mbNo),0));
        if (iResponse === 6) {
          (await this.AddToWishlist($mod.sCurrentUserKey,$mod.arrDRecentPID[$mod.iRecentPosition - 1]));
          this.btnSRWishlist1.SetCaption("- Wishlist");
        };
      } else {
        iResponse = (await pas["Vcl.Dialogs"].MessageDlg("Are you sure you want to Remove this product from your wishlist?",pas["Vcl.Dialogs"].TMsgDlgType.mtConfirmation,rtl.createSet(pas["Vcl.Dialogs"].TMsgDlgBtn.mbYes,pas["Vcl.Dialogs"].TMsgDlgBtn.mbNo),0));
        if (iResponse === 6) {
          (await this.RemoveFromWishlist($mod.sCurrentUserKey,$mod.arrDRecentPID[$mod.iRecentPosition - 1]));
          this.btnSRWishlist1.SetCaption("+ Wishlist");
        };
      };
      (await this.Displayshop());
    };
    this.btnSRWishlist2Click = async function (Sender) {
      var iResponse = 0;
      if (this.btnSRWishlist2.GetCaption().charAt(0) === "+") {
        iResponse = (await pas["Vcl.Dialogs"].MessageDlg("Are you sure you want to add this product to your wishlist?",pas["Vcl.Dialogs"].TMsgDlgType.mtConfirmation,rtl.createSet(pas["Vcl.Dialogs"].TMsgDlgBtn.mbYes,pas["Vcl.Dialogs"].TMsgDlgBtn.mbNo),0));
        if (iResponse === 6) {
          (await this.AddToWishlist($mod.sCurrentUserKey,$mod.arrDRecentPID[($mod.iRecentPosition + 1) - 1]));
          this.btnSRWishlist2.SetCaption("- Wishlist");
        };
      } else {
        iResponse = (await pas["Vcl.Dialogs"].MessageDlg("Are you sure you want to Remove this product from your wishlist?",pas["Vcl.Dialogs"].TMsgDlgType.mtConfirmation,rtl.createSet(pas["Vcl.Dialogs"].TMsgDlgBtn.mbYes,pas["Vcl.Dialogs"].TMsgDlgBtn.mbNo),0));
        if (iResponse === 6) {
          (await this.RemoveFromWishlist($mod.sCurrentUserKey,$mod.arrDRecentPID[($mod.iRecentPosition + 1) - 1]));
          this.btnSRWishlist2.SetCaption("+ Wishlist");
        };
      };
      (await this.Displayshop());
    };
    this.btnSRWishlist3Click = async function (Sender) {
      var iResponse = 0;
      if (this.btnSRWishlist3.GetCaption().charAt(0) === "+") {
        iResponse = (await pas["Vcl.Dialogs"].MessageDlg("Are you sure you want to add this product to your wishlist?",pas["Vcl.Dialogs"].TMsgDlgType.mtConfirmation,rtl.createSet(pas["Vcl.Dialogs"].TMsgDlgBtn.mbYes,pas["Vcl.Dialogs"].TMsgDlgBtn.mbNo),0));
        if (iResponse === 6) {
          (await this.AddToWishlist($mod.sCurrentUserKey,$mod.arrDRecentPID[($mod.iRecentPosition + 2) - 1]));
          this.btnSRWishlist3.SetCaption("- Wishlist");
        };
      } else {
        iResponse = (await pas["Vcl.Dialogs"].MessageDlg("Are you sure you want to Remove this product from your wishlist?",pas["Vcl.Dialogs"].TMsgDlgType.mtConfirmation,rtl.createSet(pas["Vcl.Dialogs"].TMsgDlgBtn.mbYes,pas["Vcl.Dialogs"].TMsgDlgBtn.mbNo),0));
        if (iResponse === 6) {
          (await this.RemoveFromWishlist($mod.sCurrentUserKey,$mod.arrDRecentPID[($mod.iRecentPosition + 2) - 1]));
          this.btnSRWishlist3.SetCaption("+ Wishlist");
        };
      };
      (await this.Displayshop());
    };
    this.btnSRWishlist4Click = async function (Sender) {
      var iResponse = 0;
      if (this.btnSRWishlist4.GetCaption().charAt(0) === "+") {
        iResponse = (await pas["Vcl.Dialogs"].MessageDlg("Are you sure you want to add this product to your wishlist?",pas["Vcl.Dialogs"].TMsgDlgType.mtConfirmation,rtl.createSet(pas["Vcl.Dialogs"].TMsgDlgBtn.mbYes,pas["Vcl.Dialogs"].TMsgDlgBtn.mbNo),0));
        if (iResponse === 6) {
          (await this.AddToWishlist($mod.sCurrentUserKey,$mod.arrDRecentPID[($mod.iRecentPosition + 3) - 1]));
          this.btnSRWishlist4.SetCaption("- Wishlist");
        };
      } else {
        iResponse = (await pas["Vcl.Dialogs"].MessageDlg("Are you sure you want to Remove this product from your wishlist?",pas["Vcl.Dialogs"].TMsgDlgType.mtConfirmation,rtl.createSet(pas["Vcl.Dialogs"].TMsgDlgBtn.mbYes,pas["Vcl.Dialogs"].TMsgDlgBtn.mbNo),0));
        if (iResponse === 6) {
          (await this.RemoveFromWishlist($mod.sCurrentUserKey,$mod.arrDRecentPID[($mod.iRecentPosition + 3) - 1]));
          this.btnSRWishlist4.SetCaption("+ Wishlist");
        };
      };
      (await this.Displayshop());
    };
    this.btnSAWishlist1Click = async function (Sender) {
      var iResponse = 0;
      if (this.btnSAWishlist1.GetCaption().charAt(0) === "+") {
        iResponse = (await pas["Vcl.Dialogs"].MessageDlg("Are you sure you want to add this product to your wishlist?",pas["Vcl.Dialogs"].TMsgDlgType.mtConfirmation,rtl.createSet(pas["Vcl.Dialogs"].TMsgDlgBtn.mbYes,pas["Vcl.Dialogs"].TMsgDlgBtn.mbNo),0));
        if (iResponse === 6) {
          (await this.AddToWishlist($mod.sCurrentUserKey,$mod.arrDAdminReviewedPID[$mod.iDeliveriesPosition - 1]));
          this.btnSAWishlist1.SetCaption("- Wishlist");
        };
      } else {
        iResponse = (await pas["Vcl.Dialogs"].MessageDlg("Are you sure you want to Remove this product from your wishlist?",pas["Vcl.Dialogs"].TMsgDlgType.mtConfirmation,rtl.createSet(pas["Vcl.Dialogs"].TMsgDlgBtn.mbYes,pas["Vcl.Dialogs"].TMsgDlgBtn.mbNo),0));
        if (iResponse === 6) {
          (await this.RemoveFromWishlist($mod.sCurrentUserKey,$mod.arrDAdminReviewedPID[$mod.iDeliveriesPosition - 1]));
          this.btnSAWishlist1.SetCaption("+ Wishlist");
        };
      };
      (await this.Displayshop());
    };
    this.btnSAWishlist2Click = async function (Sender) {
      var iResponse = 0;
      if (this.btnSAWishlist2.GetCaption().charAt(0) === "+") {
        iResponse = (await pas["Vcl.Dialogs"].MessageDlg("Are you sure you want to add this product to your wishlist?",pas["Vcl.Dialogs"].TMsgDlgType.mtConfirmation,rtl.createSet(pas["Vcl.Dialogs"].TMsgDlgBtn.mbYes,pas["Vcl.Dialogs"].TMsgDlgBtn.mbNo),0));
        if (iResponse === 6) {
          (await this.AddToWishlist($mod.sCurrentUserKey,$mod.arrDAdminReviewedPID[($mod.iDeliveriesPosition + 1) - 1]));
          this.btnSAWishlist2.SetCaption("- Wishlist");
        };
      } else {
        iResponse = (await pas["Vcl.Dialogs"].MessageDlg("Are you sure you want to Remove this product from your wishlist?",pas["Vcl.Dialogs"].TMsgDlgType.mtConfirmation,rtl.createSet(pas["Vcl.Dialogs"].TMsgDlgBtn.mbYes,pas["Vcl.Dialogs"].TMsgDlgBtn.mbNo),0));
        if (iResponse === 6) {
          (await this.RemoveFromWishlist($mod.sCurrentUserKey,$mod.arrDAdminReviewedPID[($mod.iDeliveriesPosition + 1) - 1]));
          this.btnSAWishlist2.SetCaption("+ Wishlist");
        };
      };
      (await this.Displayshop());
    };
    this.btnSAWishlist3Click = async function (Sender) {
      var iResponse = 0;
      if (this.btnSAWishlist3.GetCaption().charAt(0) === "+") {
        iResponse = (await pas["Vcl.Dialogs"].MessageDlg("Are you sure you want to add this product to your wishlist?",pas["Vcl.Dialogs"].TMsgDlgType.mtConfirmation,rtl.createSet(pas["Vcl.Dialogs"].TMsgDlgBtn.mbYes,pas["Vcl.Dialogs"].TMsgDlgBtn.mbNo),0));
        if (iResponse === 6) {
          (await this.AddToWishlist($mod.sCurrentUserKey,$mod.arrDAdminReviewedPID[($mod.iDeliveriesPosition + 2) - 1]));
          this.btnSAWishlist3.SetCaption("- Wishlist");
        };
      } else {
        iResponse = (await pas["Vcl.Dialogs"].MessageDlg("Are you sure you want to Remove this product from your wishlist?",pas["Vcl.Dialogs"].TMsgDlgType.mtConfirmation,rtl.createSet(pas["Vcl.Dialogs"].TMsgDlgBtn.mbYes,pas["Vcl.Dialogs"].TMsgDlgBtn.mbNo),0));
        if (iResponse === 6) {
          (await this.RemoveFromWishlist($mod.sCurrentUserKey,$mod.arrDAdminReviewedPID[($mod.iDeliveriesPosition + 2) - 1]));
          this.btnSAWishlist3.SetCaption("+ Wishlist");
        };
      };
      (await this.Displayshop());
    };
    this.btnSAWishlist4Click = async function (Sender) {
      var iResponse = 0;
      if (this.btnSAWishlist4.GetCaption().charAt(0) === "+") {
        iResponse = (await pas["Vcl.Dialogs"].MessageDlg("Are you sure you want to add this product to your wishlist?",pas["Vcl.Dialogs"].TMsgDlgType.mtConfirmation,rtl.createSet(pas["Vcl.Dialogs"].TMsgDlgBtn.mbYes,pas["Vcl.Dialogs"].TMsgDlgBtn.mbNo),0));
        if (iResponse === 6) {
          (await this.AddToWishlist($mod.sCurrentUserKey,$mod.arrDAdminReviewedPID[($mod.iDeliveriesPosition + 3) - 1]));
          this.btnSAWishlist4.SetCaption("- Wishlist");
        };
      } else {
        iResponse = (await pas["Vcl.Dialogs"].MessageDlg("Are you sure you want to Remove this product from your wishlist?",pas["Vcl.Dialogs"].TMsgDlgType.mtConfirmation,rtl.createSet(pas["Vcl.Dialogs"].TMsgDlgBtn.mbYes,pas["Vcl.Dialogs"].TMsgDlgBtn.mbNo),0));
        if (iResponse === 6) {
          (await this.RemoveFromWishlist($mod.sCurrentUserKey,$mod.arrDAdminReviewedPID[($mod.iDeliveriesPosition + 3) - 1]));
          this.btnSAWishlist4.SetCaption("+ Wishlist");
        };
      };
      (await this.Displayshop());
    };
    this.btnSDWishlist1Click = async function (Sender) {
      var iResponse = 0;
      if (this.btnSDWishlist1.GetCaption().charAt(0) === "+") {
        iResponse = (await pas["Vcl.Dialogs"].MessageDlg("Are you sure you want to add this product to your wishlist?",pas["Vcl.Dialogs"].TMsgDlgType.mtConfirmation,rtl.createSet(pas["Vcl.Dialogs"].TMsgDlgBtn.mbYes,pas["Vcl.Dialogs"].TMsgDlgBtn.mbNo),0));
        if (iResponse === 6) {
          (await this.AddToWishlist($mod.sCurrentUserKey,$mod.arrDDeliveryPID[$mod.iDeliveriesPosition - 1]));
          this.btnSDWishlist1.SetCaption("- Wishlist");
        };
      } else {
        iResponse = (await pas["Vcl.Dialogs"].MessageDlg("Are you sure you want to Remove this product from your wishlist?",pas["Vcl.Dialogs"].TMsgDlgType.mtConfirmation,rtl.createSet(pas["Vcl.Dialogs"].TMsgDlgBtn.mbYes,pas["Vcl.Dialogs"].TMsgDlgBtn.mbNo),0));
        if (iResponse === 6) {
          (await this.RemoveFromWishlist($mod.sCurrentUserKey,$mod.arrDDeliveryPID[$mod.iDeliveriesPosition - 1]));
          this.btnSDWishlist1.SetCaption("+ Wishlist");
        };
      };
      (await this.Displayshop());
    };
    this.btnSDWishlist2Click = async function (Sender) {
      var iResponse = 0;
      if (this.btnSDWishlist2.GetCaption().charAt(0) === "+") {
        iResponse = (await pas["Vcl.Dialogs"].MessageDlg("Are you sure you want to add this product to your wishlist?",pas["Vcl.Dialogs"].TMsgDlgType.mtConfirmation,rtl.createSet(pas["Vcl.Dialogs"].TMsgDlgBtn.mbYes,pas["Vcl.Dialogs"].TMsgDlgBtn.mbNo),0));
        if (iResponse === 6) {
          (await this.AddToWishlist($mod.sCurrentUserKey,$mod.arrDDeliveryPID[($mod.iDeliveriesPosition + 1) - 1]));
          this.btnSDWishlist2.SetCaption("- Wishlist");
        };
      } else {
        iResponse = (await pas["Vcl.Dialogs"].MessageDlg("Are you sure you want to Remove this product from your wishlist?",pas["Vcl.Dialogs"].TMsgDlgType.mtConfirmation,rtl.createSet(pas["Vcl.Dialogs"].TMsgDlgBtn.mbYes,pas["Vcl.Dialogs"].TMsgDlgBtn.mbNo),0));
        if (iResponse === 6) {
          (await this.RemoveFromWishlist($mod.sCurrentUserKey,$mod.arrDDeliveryPID[($mod.iDeliveriesPosition + 1) - 1]));
          this.btnSDWishlist2.SetCaption("+ Wishlist");
        };
      };
      (await this.Displayshop());
    };
    this.btnSDWishlist3Click = async function (Sender) {
      var iResponse = 0;
      if (this.btnSDWishlist3.GetCaption().charAt(0) === "+") {
        iResponse = (await pas["Vcl.Dialogs"].MessageDlg("Are you sure you want to add this product to your wishlist?",pas["Vcl.Dialogs"].TMsgDlgType.mtConfirmation,rtl.createSet(pas["Vcl.Dialogs"].TMsgDlgBtn.mbYes,pas["Vcl.Dialogs"].TMsgDlgBtn.mbNo),0));
        if (iResponse === 6) {
          (await this.AddToWishlist($mod.sCurrentUserKey,$mod.arrDDeliveryPID[($mod.iDeliveriesPosition + 2) - 1]));
          this.btnSDWishlist3.SetCaption("- Wishlist");
        };
      } else {
        iResponse = (await pas["Vcl.Dialogs"].MessageDlg("Are you sure you want to Remove this product from your wishlist?",pas["Vcl.Dialogs"].TMsgDlgType.mtConfirmation,rtl.createSet(pas["Vcl.Dialogs"].TMsgDlgBtn.mbYes,pas["Vcl.Dialogs"].TMsgDlgBtn.mbNo),0));
        if (iResponse === 6) {
          (await this.RemoveFromWishlist($mod.sCurrentUserKey,$mod.arrDDeliveryPID[($mod.iDeliveriesPosition + 2) - 1]));
          this.btnSDWishlist3.SetCaption("+ Wishlist");
        };
      };
      (await this.Displayshop());
    };
    this.btnSDWishlist4Click = async function (Sender) {
      var iResponse = 0;
      if (this.btnSDWishlist4.GetCaption().charAt(0) === "+") {
        iResponse = (await pas["Vcl.Dialogs"].MessageDlg("Are you sure you want to add this product to your wishlist?",pas["Vcl.Dialogs"].TMsgDlgType.mtConfirmation,rtl.createSet(pas["Vcl.Dialogs"].TMsgDlgBtn.mbYes,pas["Vcl.Dialogs"].TMsgDlgBtn.mbNo),0));
        if (iResponse === 6) {
          (await this.AddToWishlist($mod.sCurrentUserKey,$mod.arrDDeliveryPID[($mod.iDeliveriesPosition + 3) - 1]));
          this.btnSDWishlist4.SetCaption("- Wishlist");
        };
      } else {
        iResponse = (await pas["Vcl.Dialogs"].MessageDlg("Are you sure you want to Remove this product from your wishlist?",pas["Vcl.Dialogs"].TMsgDlgType.mtConfirmation,rtl.createSet(pas["Vcl.Dialogs"].TMsgDlgBtn.mbYes,pas["Vcl.Dialogs"].TMsgDlgBtn.mbNo),0));
        if (iResponse === 6) {
          (await this.RemoveFromWishlist($mod.sCurrentUserKey,$mod.arrDDeliveryPID[($mod.iDeliveriesPosition + 3) - 1]));
          this.btnSDWishlist4.SetCaption("+ Wishlist");
        };
      };
      (await this.Displayshop());
    };
    this.btnVPWishListClick = async function (Sender) {
      var iResponse = 0;
      if (this.btnVPWishList.GetCaption() === "Add to Wishlist") {
        iResponse = (await pas["Vcl.Dialogs"].MessageDlg("Are you sure you want to add this product to your wishlist?",pas["Vcl.Dialogs"].TMsgDlgType.mtConfirmation,rtl.createSet(pas["Vcl.Dialogs"].TMsgDlgBtn.mbYes,pas["Vcl.Dialogs"].TMsgDlgBtn.mbNo),0));
        if (iResponse === 6) {
          (await this.AddToWishlist($mod.sCurrentUserKey,$mod.sCurrentProductID));
          this.btnVPWishList.SetCaption("Remove from Wishlist");
        };
      } else {
        iResponse = (await pas["Vcl.Dialogs"].MessageDlg("Are you sure you want to Remove this product from your wishlist?",pas["Vcl.Dialogs"].TMsgDlgType.mtConfirmation,rtl.createSet(pas["Vcl.Dialogs"].TMsgDlgBtn.mbYes,pas["Vcl.Dialogs"].TMsgDlgBtn.mbNo),0));
        if (iResponse === 6) {
          (await this.RemoveFromWishlist($mod.sCurrentUserKey,$mod.sCurrentProductID));
          this.btnVPWishList.SetCaption("Add to Wishlist");
        };
      };
    };
    this.btnLPWishlist1Click = async function (Sender) {
      var iResponse = 0;
      if (this.btnLPWishlist1.GetCaption().charAt(0) === "+") {
        iResponse = (await pas["Vcl.Dialogs"].MessageDlg("Are you sure you want to add this product to your wishlist?",pas["Vcl.Dialogs"].TMsgDlgType.mtConfirmation,rtl.createSet(pas["Vcl.Dialogs"].TMsgDlgBtn.mbYes,pas["Vcl.Dialogs"].TMsgDlgBtn.mbNo),0));
        if (iResponse === 6) {
          (await this.AddToWishlist($mod.sCurrentUserKey,$mod.arrLPKey[$mod.iListPosition - 1]));
          this.btnLPWishlist1.SetCaption("- Wishlist");
        };
      } else {
        iResponse = (await pas["Vcl.Dialogs"].MessageDlg("Are you sure you want to Remove this product from your wishlist?",pas["Vcl.Dialogs"].TMsgDlgType.mtConfirmation,rtl.createSet(pas["Vcl.Dialogs"].TMsgDlgBtn.mbYes,pas["Vcl.Dialogs"].TMsgDlgBtn.mbNo),0));
        if (iResponse === 6) {
          (await this.RemoveFromWishlist($mod.sCurrentUserKey,$mod.arrLPKey[$mod.iListPosition - 1]));
          this.btnLPWishlist1.SetCaption("+ Wishlist");
        };
      };
    };
    this.btnLPWishlist2Click = async function (Sender) {
      var iResponse = 0;
      if (this.btnLPWishlist2.GetCaption().charAt(0) === "+") {
        iResponse = (await pas["Vcl.Dialogs"].MessageDlg("Are you sure you want to add this product to your wishlist?",pas["Vcl.Dialogs"].TMsgDlgType.mtConfirmation,rtl.createSet(pas["Vcl.Dialogs"].TMsgDlgBtn.mbYes,pas["Vcl.Dialogs"].TMsgDlgBtn.mbNo),0));
        if (iResponse === 6) {
          (await this.AddToWishlist($mod.sCurrentUserKey,$mod.arrLPKey[($mod.iListPosition + 1) - 1]));
          this.btnLPWishlist2.SetCaption("- Wishlist");
        };
      } else {
        iResponse = (await pas["Vcl.Dialogs"].MessageDlg("Are you sure you want to Remove this product from your wishlist?",pas["Vcl.Dialogs"].TMsgDlgType.mtConfirmation,rtl.createSet(pas["Vcl.Dialogs"].TMsgDlgBtn.mbYes,pas["Vcl.Dialogs"].TMsgDlgBtn.mbNo),0));
        if (iResponse === 6) {
          (await this.RemoveFromWishlist($mod.sCurrentUserKey,$mod.arrLPKey[($mod.iListPosition + 1) - 1]));
          this.btnLPWishlist2.SetCaption("+ Wishlist");
        };
      };
    };
    this.btnLPWishlist3Click = async function (Sender) {
      var iResponse = 0;
      if (this.btnLPWishlist3.GetCaption().charAt(0) === "+") {
        iResponse = (await pas["Vcl.Dialogs"].MessageDlg("Are you sure you want to add this product to your wishlist?",pas["Vcl.Dialogs"].TMsgDlgType.mtConfirmation,rtl.createSet(pas["Vcl.Dialogs"].TMsgDlgBtn.mbYes,pas["Vcl.Dialogs"].TMsgDlgBtn.mbNo),0));
        if (iResponse === 6) {
          (await this.AddToWishlist($mod.sCurrentUserKey,$mod.arrLPKey[($mod.iListPosition + 2) - 1]));
          this.btnLPWishlist3.SetCaption("- Wishlist");
        };
      } else {
        iResponse = (await pas["Vcl.Dialogs"].MessageDlg("Are you sure you want to Remove this product from your wishlist?",pas["Vcl.Dialogs"].TMsgDlgType.mtConfirmation,rtl.createSet(pas["Vcl.Dialogs"].TMsgDlgBtn.mbYes,pas["Vcl.Dialogs"].TMsgDlgBtn.mbNo),0));
        if (iResponse === 6) {
          (await this.RemoveFromWishlist($mod.sCurrentUserKey,$mod.arrLPKey[($mod.iListPosition + 2) - 1]));
          this.btnLPWishlist3.SetCaption("+ Wishlist");
        };
      };
    };
    this.btnLPWishlist4Click = async function (Sender) {
      var iResponse = 0;
      if (this.btnLPWishlist4.GetCaption().charAt(0) === "+") {
        iResponse = (await pas["Vcl.Dialogs"].MessageDlg("Are you sure you want to add this product to your wishlist?",pas["Vcl.Dialogs"].TMsgDlgType.mtConfirmation,rtl.createSet(pas["Vcl.Dialogs"].TMsgDlgBtn.mbYes,pas["Vcl.Dialogs"].TMsgDlgBtn.mbNo),0));
        if (iResponse === 6) {
          (await this.AddToWishlist($mod.sCurrentUserKey,$mod.arrLPKey[($mod.iListPosition + 3) - 1]));
          this.btnLPWishlist4.SetCaption("- Wishlist");
        };
      } else {
        iResponse = (await pas["Vcl.Dialogs"].MessageDlg("Are you sure you want to Remove this product from your wishlist?",pas["Vcl.Dialogs"].TMsgDlgType.mtConfirmation,rtl.createSet(pas["Vcl.Dialogs"].TMsgDlgBtn.mbYes,pas["Vcl.Dialogs"].TMsgDlgBtn.mbNo),0));
        if (iResponse === 6) {
          (await this.RemoveFromWishlist($mod.sCurrentUserKey,$mod.arrLPKey[($mod.iListPosition + 3) - 1]));
          this.btnLPWishlist4.SetCaption("+ Wishlist");
        };
      };
    };
    this.cbxLPCategoryChange = function (Sender) {
      if (this.cbxLPCategory.GetIdx() === 1) {
        this.cbxLPSortBy.SetIdx(1);
        this.rgpLPSortType.SetIdx(0);
        this.cbxLPSortBy.SetEnabled(false);
        this.rgpLPSortType.SetEnabled(false);
        this.rgpLPSortType.SetHint("Not available for wishlist");
        this.cbxLPSortBy.SetHint("Not available for wishlist");
      } else {
        this.cbxLPSortBy.SetEnabled(true);
        this.cbxLPSortBy.SetHint("");
        this.rgpLPSortType.SetEnabled(true);
        this.rgpLPSortType.SetHint("");
      };
      if (this.cbxLPCategory.GetIdx() === 4) {
        this.sedLPMoreThan.SetV(0);
        this.sedLPLessThan.SetV(0);
        this.pnlLPPriceRange.SetVisible(true);
      } else this.pnlLPPriceRange.SetVisible(false);
    };
    this.tsLoginExit = function (Sender) {
      this.edtLIUsername.Clear();
      this.edtLIPassword.Clear();
      this.btnLIShowHide.Glyph.LoadFromFile("Show.bmp");
      this.edtLIPassword.SetPasswordChar("*");
    };
    this.tsSignUpExit = function (Sender) {
      this.edtSUUsername.Clear();
      this.edtSUPassword.Clear();
      this.edtSUFirstName.Clear();
      this.edtSUSurname.Clear();
      this.edtSUConfPassword.Clear();
      this.edtSUAdminPass.Clear();
      this.chkSUAdminPass.SetC(false);
      this.cbxSUGender.SetIdx(-1);
      this.btnSUShowHide.Glyph.LoadFromFile("Show.bmp");
      this.btnSUConfShowHide.Glyph.LoadFromFile("Show.bmp");
    };
    this.cbxPStatisticClick = function (Sender) {
      var sSQL = "";
      var $tmp = this.cbxPStatistic.GetIdx();
      if ($tmp === 0) {
        sSQL = " Select ItemName as [Product name], Sold as [Amount Sold] " + " from tblProducts " + " where SellerID = " + pas["System.SysUtils"].QuotedStr($mod.sCurrentUserKey) + " order by Sold desc ";
        this.qryMain.SetActive(false);
        this.qryMain.SQL.SetText(sSQL);
        this.qryMain.SetActive(true);
      } else if ($tmp === 1) {
        sSQL = " Select P.Itemname As [Product Name], count(*) as [Amount purchased] " + " from tblProducts P, tblTransactions T " + " where (T.BuyerID = " + pas["System.SysUtils"].QuotedStr($mod.sCurrentUserKey) + ') AND (T.ProductID = P.ProductID) AND (T.TransactionStatus = "Successful") ' + " group by P.ProductID, P.ItemName " + " order by count(*) DESC ";
        this.qryMain.SetActive(false);
        this.qryMain.SQL.SetText(sSQL);
        this.qryMain.SetActive(true);
      } else if ($tmp === 2) {
        sSQL = " Select Itemname as [Product Name], (count(*) * P.Price) as [Total expenditure (Store points)] " + " from tblProducts P, tblTransactions T " + " where (P.ProductID = T.ProductID) AND (T.BuyerID = " + pas["System.SysUtils"].QuotedStr($mod.sCurrentUserKey) + ') AND (T.Transactionstatus = "Successful") ' + " group by P.ProductID, P.Price, P.Itemname";
        this.qryMain.SetActive(false);
        this.qryMain.SQL.SetText(sSQL);
        this.qryMain.SetActive(true);
      } else if ($tmp === 3) {
        sSQL = " Select P.Itemname as [Product Name], P.Sold * P.Price as [Total earnings (Store points)]  " + " from tblProducts P " + " where P.SellerID = " + pas["System.SysUtils"].QuotedStr($mod.sCurrentUserKey);
        this.qryMain.SetActive(false);
        this.qryMain.SQL.SetText(sSQL);
        this.qryMain.SetActive(true);
      } else if ($tmp === 4) {
        sSQL = " Select sum(P.Sold * P.Price) as [Total earnings (Store points)]  " + " from tblProducts P " + " where P.SellerID = " + pas["System.SysUtils"].QuotedStr($mod.sCurrentUserKey);
        this.qryMain.SetActive(false);
        this.qryMain.SQL.SetText(sSQL);
        this.qryMain.SetActive(true);
      };
      this.lblPStatistic.SetCaption(this.cbxPStatistic.GetText());
    };
    this.imgEPBackClick = function (Sender) {
      this.pcMain.SetActivePage(this.tsViewProduct);
    };
    this.btnVPEditProductClick = function (Sender) {
      this.pcMain.SetActivePage(this.tsEditProduct);
      this.LoadEditProductPage($mod.sCurrentProductID);
    };
    this.btnEPUpdateNameClick = async function (Sender) {
      var bflag = false;
      var sNewName = "";
      var iResponse = 0;
      if (this.edtEPProductName.GetText() === "") {
        this.edtEPProductName.SetColor(255);
        (await pas["Vcl.Dialogs"].ShowMessage("Please enter the product's new name"));
        this.edtEPProductName.SetColor(16777215);
        this.edtEPProductName.SetFocus();
        return;
      };
      sNewName = this.edtEPProductName.GetText();
      this.SwitchToProducts();
      this.adoMain.SetFiltered(false);
      this.adoMain.SetFilter("SellerID = " + pas["System.SysUtils"].QuotedStr($mod.sCurrentUserKey));
      this.adoMain.SetFiltered(true);
      this.adoMain.First();
      while (!this.adoMain.GetEof()) {
        if (pas["System.SysUtils"].UpperCase(this.adoMain.GetStr("ItemName")) === pas["System.SysUtils"].UpperCase(sNewName)) {
          (await pas["Vcl.Dialogs"].ShowMessage("You are already selling a product with this name, please choose a unique name"));
          return;
        } else this.adoMain.Next();
      };
      this.adoMain.SetFiltered(false);
      this.adoMain.First();
      bflag = false;
      iResponse = (await pas["Vcl.Dialogs"].MessageDlg("Are you sure you want to edit the product's name?",pas["Vcl.Dialogs"].TMsgDlgType.mtConfirmation,rtl.createSet(pas["Vcl.Dialogs"].TMsgDlgBtn.mbYes,pas["Vcl.Dialogs"].TMsgDlgBtn.mbNo),0));
      if (iResponse === 6) {
        while (!this.adoMain.GetEof() && (bflag === false)) {
          if (this.adoMain.GetStr("ProductID") === $mod.sCurrentProductID) {
            bflag = true;
            this.adoMain.Edit();
            this.adoMain.SetValue("ItemName",sNewName);
            this.adoMain.Post();
            (await pas["Vcl.Dialogs"].ShowMessage("The product's name has been successfully updated to " + sNewName));
            this.edtEPProductName.Clear();
            this.lblEPProductName.SetCaption(sNewName);
          } else this.adoMain.Next();
        };
      } else return;
    };
    this.btnEPUpdatestockClick = async function (Sender) {
      var iResponse = 0;
      var iNewStock = 0;
      var bflag = false;
      if (this.sedEPStock.GetV() < 0) {
        (await pas["Vcl.Dialogs"].ShowMessage("Please enter a valid stock"));
        return;
      };
      iResponse = (await pas["Vcl.Dialogs"].MessageDlg("Are you sure you want to update the product's stock?",pas["Vcl.Dialogs"].TMsgDlgType.mtConfirmation,rtl.createSet(pas["Vcl.Dialogs"].TMsgDlgBtn.mbYes,pas["Vcl.Dialogs"].TMsgDlgBtn.mbNo),0));
      if (iResponse === 6) {
        this.SwitchToProducts();
        iNewStock = this.sedEPStock.GetV();
        this.adoMain.First();
        bflag = false;
        while (!this.adoMain.GetEof() && (bflag === false)) {
          if (this.adoMain.GetStr("ProductID") === $mod.sCurrentProductID) {
            this.adoMain.Edit();
            this.adoMain.SetValue("Stock",iNewStock);
            this.adoMain.Post();
            bflag = true;
          } else this.adoMain.Next();
        };
      };
    };
    this.btnEPUpdatePriceClick = async function (Sender) {
      var iResponse = 0;
      var iNewPrice = 0;
      var bflag = false;
      if (this.sedEPPrice.GetV() < 0) {
        (await pas["Vcl.Dialogs"].ShowMessage("Please enter a valid Price"));
        return;
      };
      iResponse = (await pas["Vcl.Dialogs"].MessageDlg("Are you sure you want to update the product's Price?",pas["Vcl.Dialogs"].TMsgDlgType.mtConfirmation,rtl.createSet(pas["Vcl.Dialogs"].TMsgDlgBtn.mbYes,pas["Vcl.Dialogs"].TMsgDlgBtn.mbNo),0));
      if (iResponse === 6) {
        this.SwitchToProducts();
        iNewPrice = this.sedEPPrice.GetV();
        this.adoMain.First();
        bflag = false;
        while (!this.adoMain.GetEof() && (bflag === false)) {
          if (this.adoMain.GetStr("ProductID") === $mod.sCurrentProductID) {
            this.adoMain.Edit();
            this.adoMain.SetValue("price",iNewPrice);
            this.adoMain.Post();
            bflag = true;
          } else this.adoMain.Next();
        };
        (await pas["Vcl.Dialogs"].ShowMessage("The Price has been successfully updated"));
      };
    };
    this.btnEPUpdateTimeClick = async function (Sender) {
      var iResponse = 0;
      var iNewTime = 0;
      var bflag = false;
      if (this.sedEPDeliveryTime.GetV() < 0) {
        (await pas["Vcl.Dialogs"].ShowMessage("Please enter a valid delivery time"));
        return;
      };
      iResponse = (await pas["Vcl.Dialogs"].MessageDlg("Are you sure you want to update the product's delivery time?",pas["Vcl.Dialogs"].TMsgDlgType.mtConfirmation,rtl.createSet(pas["Vcl.Dialogs"].TMsgDlgBtn.mbYes,pas["Vcl.Dialogs"].TMsgDlgBtn.mbNo),0));
      if (iResponse === 6) {
        this.SwitchToProducts();
        iNewTime = this.sedEPDeliveryTime.GetV();
        this.adoMain.First();
        bflag = false;
        while (!this.adoMain.GetEof() && (bflag === false)) {
          if (this.adoMain.GetStr("ProductID") === $mod.sCurrentProductID) {
            this.adoMain.Edit();
            this.adoMain.SetValue("DeliveryTime",iNewTime);
            this.adoMain.Post();
            bflag = true;
          } else this.adoMain.Next();
        };
      };
    };
    this.btnEPChooseLogoClick = async function (Sender) {
      if ((await this.dlgOPItemLogo.Execute())) {
        this.imgEPLogo.FPicture.LoadFromFile(this.dlgOPItemLogo.FFile);
      };
    };
    this.btnEPResetLogoClick = function (Sender) {
      if (pas["System.SysUtils"].FileExists("ProductLogos\\" + $mod.sCurrentProductID + ".png")) {
        this.imgEPLogo.FPicture.LoadFromFile("ProductLogos\\" + $mod.sCurrentProductID + ".png")}
       else this.imgEPLogo.FPicture.LoadFromFile("ProductLogos\\NoLogo.png");
    };
    this.btnEPEditlogoClick = async function (Sender) {
      var iResponse = 0;
      iResponse = (await pas["Vcl.Dialogs"].MessageDlg("Are you sure you want to permanently change the product's logo?",pas["Vcl.Dialogs"].TMsgDlgType.mtConfirmation,rtl.createSet(pas["Vcl.Dialogs"].TMsgDlgBtn.mbYes,pas["Vcl.Dialogs"].TMsgDlgBtn.mbNo),0));
      if (iResponse === 6) {
        this.imgEPLogo.FPicture.SaveToFile("ProductLogos\\" + $mod.sCurrentProductID + ".png");
      };
    };
    this.lblWAShopClick = async function (Sender) {
      (await this.StorelistedProducts("All Products","ProductID","DESC"));
      (await this.DisplayListedProducts(1));
      $mod.iListPosition = 1;
      $mod.tsPreviousPage = this.pcMain.FPage;
      this.pcMain.SetActivePage(this.tsListProducts);
    };
    this.lblWAStatsClick = function (Sender) {
      this.pcMain.SetActivePage(this.tsAdminStats);
    };
    this.cbxASCriteriaClick = function (Sender) {
      var sSQL = "";
      var $tmp = this.cbxASCriteria.GetIdx();
      if ($tmp === 0) {
        sSQL = "Select * from tblUsers";
        this.qryMain.SetActive(false);
        this.qryMain.SQL.SetText(sSQL);
        this.qryMain.SetActive(true);
      } else if ($tmp === 1) {
        sSQL = "Select * from tblProducts";
        this.qryMain.SetActive(false);
        this.qryMain.SQL.SetText(sSQL);
        this.qryMain.SetActive(true);
      } else if ($tmp === 2) {
        sSQL = "Select * from tblTransactions";
        this.qryMain.SetActive(false);
        this.qryMain.SQL.SetText(sSQL);
        this.qryMain.SetActive(true);
      } else if ($tmp === 3) {
        sSQL = " Select Itemname as [Product Name], (Sold * Price) as [Amount earned] " + " from tblProducts " + " order by (Sold * Price) DESC";
        this.qryMain.SetActive(false);
        this.qryMain.SQL.SetText(sSQL);
        this.qryMain.SetActive(true);
      };
    };
    this.lblWABackClick = function (Sender) {
      this.pcMain.SetActivePage(this.tsLogin);
    };
    this.imgBack13Click = function (Sender) {
      this.pcMain.SetActivePage(this.tsAdminWelcome);
    };
    this.btnEPDeleteClick = async function (Sender) {
      var bflag = false;
      var iResponse = 0;
      var tf = null;
      var arrNewWishlist = rtl.arraySetLength(null,"",1000);
      var iCount = 0;
      var slyn = "";
      var sAddedLine = "";
      var sProductID = "";
      var ipos = 0;
      var i = 0;
      iResponse = (await pas["Vcl.Dialogs"].MessageDlg("Are you sure you want to delete this product? There is no going back",pas["Vcl.Dialogs"].TMsgDlgType.mtConfirmation,rtl.createSet(pas["Vcl.Dialogs"].TMsgDlgBtn.mbYes,pas["Vcl.Dialogs"].TMsgDlgBtn.mbNo),0));
      if (iResponse === 6) {
        this.SwitchToTransactions();
        this.adoMain.First();
        while (!this.adoMain.GetEof()) {
          if (this.adoMain.GetStr("ProductID") === $mod.sCurrentProductID) {
            this.adoMain.Delete();
          } else this.adoMain.Next();
        };
        this.SwitchToProducts();
        this.adoMain.First();
        bflag = false;
        while (!this.adoMain.GetEof() && (bflag === false)) {
          if (this.adoMain.GetStr("ProductID") === $mod.sCurrentProductID) {
            bflag = true;
            this.adoMain.Delete();
          } else this.adoMain.Next();
        };
        if (pas["System.SysUtils"].FileExists("ProductLogos\\" + $mod.sCurrentProductID + ".png")) pas["System.SysUtils"].DeleteFile("ProductLogos\\" + $mod.sCurrentProductID + ".png");
        if (pas["System.SysUtils"].FileExists("ProductDescriptions\\" + $mod.sCurrentProductID + ".txt")) pas["System.SysUtils"].DeleteFile("ProductDescriptions\\" + $mod.sCurrentProductID + ".txt");
        if (pas["System.SysUtils"].FileExists("ProductReviews\\" + $mod.sCurrentProductID + ".txt")) pas["System.SysUtils"].DeleteFile("ProductReviews\\" + $mod.sCurrentProductID + ".txt");
        pas["System.SysUtils"].AssignFile({get: function () {
            return tf;
          }, set: function (v) {
            tf = v;
          }},"Wishlists.txt");
        pas["System.SysUtils"].Reset(tf);
        iCount = 0;
        while (!pas["System.SysUtils"].Eof(tf)) {
          pas["System.SysUtils"].Readln(tf,{get: function () {
              return slyn;
            }, set: function (v) {
              slyn = v;
            }});
          sAddedLine = slyn;
          ipos = pas.System.Pos("*",slyn);
          pas.System.Delete({get: function () {
              return slyn;
            }, set: function (v) {
              slyn = v;
            }},1,ipos);
          sProductID = slyn;
          if (sProductID !== $mod.sCurrentProductID) {
            iCount += 1;
            arrNewWishlist[iCount - 1] = sAddedLine;
          };
        };
        pas["System.SysUtils"].Rewrite(tf);
        pas["System.SysUtils"].Append(tf);
        for (var $l = 1, $end = iCount; $l <= $end; $l++) {
          i = $l;
          pas["System.SysUtils"].Writeln(tf,arrNewWishlist[i - 1]);
        };
        pas["System.SysUtils"].CloseFile(tf);
        (await pas["Vcl.Dialogs"].ShowMessage("Record successfully deleted"));
        this.pcMain.SetActivePage(this.tsWelcome);
      };
    };
    this.Displayshop = async function () {
      var i = 0;
      var tf = null;
      var bflag = false;
      var sTfUserID = "";
      var sTFProductID = "";
      var ipos = 0;
      var sLine = "";
      this.SwitchToProducts();
      i = 1;
      this.adoMain.SetSort("ProductID DESC");
      this.adoMain.First();
      while (!this.adoMain.GetEof()) {
        $mod.arrDRecentPID[i - 1] = this.adoMain.GetStr("ProductID");
        $mod.arrDRecentPPrice[i - 1] = this.adoMain.GetInt("Price");
        $mod.arrDRecentPName[i - 1] = this.adoMain.GetStr("ItemName");
        pas["System.SysUtils"].AssignFile({get: function () {
            return tf;
          }, set: function (v) {
            tf = v;
          }},"Wishlists.txt");
        pas["System.SysUtils"].Reset(tf);
        bflag = false;
        while (!pas["System.SysUtils"].Eof(tf) && (bflag === false)) {
          pas["System.SysUtils"].Readln(tf,{get: function () {
              return sLine;
            }, set: function (v) {
              sLine = v;
            }});
          ipos = pas.System.Pos("*",sLine);
          sTfUserID = pas.System.Copy(sLine,1,ipos - 1);
          if (sTfUserID === $mod.sCurrentUserKey) {
            pas.System.Delete({get: function () {
                return sLine;
              }, set: function (v) {
                sLine = v;
              }},1,ipos);
            sTFProductID = sLine;
            if (sTFProductID === $mod.arrDRecentPID[i - 1]) {
              bflag = true;
            };
          };
        };
        pas["System.SysUtils"].CloseFile(tf);
        $mod.arrDRecentinWishlist[i - 1] = bflag;
        i += 1;
        this.adoMain.Next();
      };
      $mod.iRecentAmount = i;
      i = 1;
      this.adoMain.SetFiltered(false);
      this.adoMain.SetFilter("(EcoValue > -1)");
      this.adoMain.SetFiltered(true);
      this.adoMain.SetSort("EcoValue DESC, ProductID ASC");
      this.adoMain.First();
      if (this.adoMain.GetCount() > 4) {
        while (!this.adoMain.GetEof()) {
          if (this.adoMain.GetStr("SellerID") !== $mod.sCurrentUserKey) {
            $mod.arrDAdminReviewedPID[i - 1] = this.adoMain.GetStr("ProductID");
            $mod.arrDAdminReviewedPPrice[i - 1] = this.adoMain.GetInt("Price");
            $mod.arrDAdminReviewedPName[i - 1] = this.adoMain.GetStr("ItemName");
            pas["System.SysUtils"].AssignFile({get: function () {
                return tf;
              }, set: function (v) {
                tf = v;
              }},"Wishlists.txt");
            pas["System.SysUtils"].Reset(tf);
            bflag = false;
            while (!pas["System.SysUtils"].Eof(tf) && (bflag === false)) {
              pas["System.SysUtils"].Readln(tf,{get: function () {
                  return sLine;
                }, set: function (v) {
                  sLine = v;
                }});
              ipos = pas.System.Pos("*",sLine);
              sTfUserID = pas.System.Copy(sLine,1,ipos - 1);
              if (sTfUserID === $mod.sCurrentUserKey) {
                pas.System.Delete({get: function () {
                    return sLine;
                  }, set: function (v) {
                    sLine = v;
                  }},1,ipos);
                sTFProductID = sLine;
                if (sTFProductID === $mod.arrDAdminReviewedPID[i - 1]) {
                  bflag = true;
                };
              };
            };
            pas["System.SysUtils"].CloseFile(tf);
            $mod.arrDAdminReviewedinWishlist[i - 1] = bflag;
            i += 1;
          };
          this.adoMain.Next();
        };
        $mod.iAdminReviewedAmount = i;
      } else {
        (await pas["Vcl.Dialogs"].ShowMessage("Not enough Products have been admin reviewed. Working on it!"));
        $mod.iAdminReviewedAmount = 0;
      };
      this.adoMain.SetSort("DeliveryTime ASC");
      i = 1;
      this.adoMain.First();
      while (!this.adoMain.GetEof()) {
        if (this.adoMain.GetStr("SellerID") !== $mod.sCurrentUserKey) {
          $mod.arrDDeliveryPID[i - 1] = this.adoMain.GetStr("ProductID");
          $mod.arrDDeliveryPPrice[i - 1] = this.adoMain.GetInt("Price");
          $mod.arrDDeliveryPName[i - 1] = this.adoMain.GetStr("ItemName");
          pas["System.SysUtils"].AssignFile({get: function () {
              return tf;
            }, set: function (v) {
              tf = v;
            }},"Wishlists.txt");
          pas["System.SysUtils"].Reset(tf);
          bflag = false;
          while (!pas["System.SysUtils"].Eof(tf) && (bflag === false)) {
            pas["System.SysUtils"].Readln(tf,{get: function () {
                return sLine;
              }, set: function (v) {
                sLine = v;
              }});
            ipos = pas.System.Pos("*",sLine);
            sTfUserID = pas.System.Copy(sLine,1,ipos - 1);
            if (sTfUserID === $mod.sCurrentUserKey) {
              pas.System.Delete({get: function () {
                  return sLine;
                }, set: function (v) {
                  sLine = v;
                }},1,ipos);
              sTFProductID = sLine;
              if (sTFProductID === $mod.arrDDeliveryPID[i - 1]) {
                bflag = true;
              };
            };
          };
          pas["System.SysUtils"].CloseFile(tf);
          $mod.arrDDeliveryinWishlist[i - 1] = bflag;
          i += 1;
        };
        this.adoMain.Next();
      };
      $mod.iDeliveriesAmount = i;
      this.DisplayRecent();
      this.DisplayAdminReviewed();
      this.DisplayDeliveries();
    };
    this.DisplayRecent = function () {
      this.lblSRPrice1.SetCaption(pas["System.SysUtils"].IntToStr($mod.arrDRecentPPrice[$mod.iRecentPosition - 1]) + " Points");
      this.lblSRPrice2.SetCaption(pas["System.SysUtils"].IntToStr($mod.arrDRecentPPrice[($mod.iRecentPosition + 1) - 1]) + " Points");
      this.lblSRPrice3.SetCaption(pas["System.SysUtils"].IntToStr($mod.arrDRecentPPrice[($mod.iRecentPosition + 2) - 1]) + " Points");
      this.lblSRPrice4.SetCaption(pas["System.SysUtils"].IntToStr($mod.arrDRecentPPrice[($mod.iRecentPosition + 3) - 1]) + " Points");
      if (pas["System.SysUtils"].FileExists("ProductLogos\\" + $mod.arrDRecentPID[$mod.iRecentPosition - 1] + ".png")) {
        this.imgSRLogo1.FPicture.LoadFromFile("ProductLogos\\" + $mod.arrDRecentPID[$mod.iRecentPosition - 1] + ".png");
      } else {
        this.imgSRLogo1.FPicture.LoadFromFile("ProductLogos\\NoLogo.png");
      };
      if (pas["System.SysUtils"].FileExists("ProductLogos\\" + $mod.arrDRecentPID[($mod.iRecentPosition + 1) - 1] + ".png")) {
        this.imgSRLogo2.FPicture.LoadFromFile("ProductLogos\\" + $mod.arrDRecentPID[($mod.iRecentPosition + 1) - 1] + ".png");
      } else {
        this.imgSRLogo2.FPicture.LoadFromFile("ProductLogos\\NoLogo.png");
      };
      if (pas["System.SysUtils"].FileExists("ProductLogos\\" + $mod.arrDRecentPID[($mod.iRecentPosition + 2) - 1] + ".png")) {
        this.imgSRLogo3.FPicture.LoadFromFile("ProductLogos\\" + $mod.arrDRecentPID[($mod.iRecentPosition + 2) - 1] + ".png");
      } else {
        this.imgSRLogo3.FPicture.LoadFromFile("ProductLogos\\NoLogo.png");
      };
      if (pas["System.SysUtils"].FileExists("ProductLogos\\" + $mod.arrDRecentPID[($mod.iRecentPosition + 3) - 1] + ".png")) {
        this.imgSRLogo4.FPicture.LoadFromFile("ProductLogos\\" + $mod.arrDRecentPID[($mod.iRecentPosition + 3) - 1] + ".png");
      } else {
        this.imgSRLogo4.FPicture.LoadFromFile("ProductLogos\\NoLogo.png");
      };
      this.imgSRLogo1.SetHint($mod.arrDRecentPName[$mod.iRecentPosition - 1]);
      this.imgSRLogo2.SetHint($mod.arrDRecentPName[($mod.iRecentPosition + 1) - 1]);
      this.imgSRLogo3.SetHint($mod.arrDRecentPName[($mod.iRecentPosition + 2) - 1]);
      this.imgSRLogo4.SetHint($mod.arrDRecentPName[($mod.iRecentPosition + 3) - 1]);
      var $tmp = $mod.arrDRecentinWishlist[$mod.iRecentPosition - 1];
      if ($tmp === true) {
        this.btnSRWishlist1.SetCaption("- Wishlist")}
       else if ($tmp === false) this.btnSRWishlist1.SetCaption("+ Wishlist");
      var $tmp1 = $mod.arrDRecentinWishlist[($mod.iRecentPosition + 1) - 1];
      if ($tmp1 === true) {
        this.btnSRWishlist2.SetCaption("- Wishlist")}
       else if ($tmp1 === false) this.btnSRWishlist2.SetCaption("+ Wishlist");
      var $tmp2 = $mod.arrDRecentinWishlist[($mod.iRecentPosition + 2) - 1];
      if ($tmp2 === true) {
        this.btnSRWishlist3.SetCaption("- Wishlist")}
       else if ($tmp2 === false) this.btnSRWishlist3.SetCaption("+ Wishlist");
      var $tmp3 = $mod.arrDRecentinWishlist[($mod.iRecentPosition + 3) - 1];
      if ($tmp3 === true) {
        this.btnSRWishlist4.SetCaption("- Wishlist")}
       else if ($tmp3 === false) this.btnSRWishlist4.SetCaption("+ Wishlist");
    };
    this.DisplayAdminReviewed = function () {
      if ($mod.iAdminReviewedAmount === 0) {
        this.lblSAPrice1.SetCaption("Not enough records");
        this.lblSAPrice2.SetCaption("Not enough records");
        this.lblSAPrice3.SetCaption("Not enough records");
        this.lblSAPrice4.SetCaption("Not enough records");
        return;
      };
      this.lblSAPrice1.SetCaption(pas["System.SysUtils"].IntToStr($mod.arrDAdminReviewedPPrice[$mod.iAdminreviewedPosition - 1]) + " Points");
      this.lblSAPrice2.SetCaption(pas["System.SysUtils"].IntToStr($mod.arrDAdminReviewedPPrice[($mod.iAdminreviewedPosition + 1) - 1]) + " Points");
      this.lblSAPrice3.SetCaption(pas["System.SysUtils"].IntToStr($mod.arrDAdminReviewedPPrice[($mod.iAdminreviewedPosition + 2) - 1]) + " Points");
      this.lblSAPrice4.SetCaption(pas["System.SysUtils"].IntToStr($mod.arrDAdminReviewedPPrice[($mod.iAdminreviewedPosition + 3) - 1]) + " Points");
      if (pas["System.SysUtils"].FileExists("ProductLogos\\" + $mod.arrDAdminReviewedPID[$mod.iAdminreviewedPosition - 1] + ".png")) {
        this.imgSALogo1.FPicture.LoadFromFile("ProductLogos\\" + $mod.arrDAdminReviewedPID[$mod.iAdminreviewedPosition - 1] + ".png");
      } else {
        this.imgSALogo1.FPicture.LoadFromFile("ProductLogos\\NoLogo.png");
      };
      if (pas["System.SysUtils"].FileExists("ProductLogos\\" + $mod.arrDAdminReviewedPID[($mod.iAdminreviewedPosition + 1) - 1] + ".png")) {
        this.imgSALogo2.FPicture.LoadFromFile("ProductLogos\\" + $mod.arrDAdminReviewedPID[($mod.iAdminreviewedPosition + 1) - 1] + ".png");
      } else {
        this.imgSALogo2.FPicture.LoadFromFile("ProductLogos\\NoLogo.png");
      };
      if (pas["System.SysUtils"].FileExists("ProductLogos\\" + $mod.arrDAdminReviewedPID[($mod.iAdminreviewedPosition + 2) - 1] + ".png")) {
        this.imgSALogo3.FPicture.LoadFromFile("ProductLogos\\" + $mod.arrDAdminReviewedPID[($mod.iAdminreviewedPosition + 2) - 1] + ".png");
      } else {
        this.imgSALogo3.FPicture.LoadFromFile("ProductLogos\\NoLogo.png");
      };
      if (pas["System.SysUtils"].FileExists("ProductLogos\\" + $mod.arrDAdminReviewedPID[($mod.iAdminreviewedPosition + 3) - 1] + ".png")) {
        this.imgSALogo4.FPicture.LoadFromFile("ProductLogos\\" + $mod.arrDAdminReviewedPID[($mod.iAdminreviewedPosition + 3) - 1] + ".png");
      } else {
        this.imgSALogo4.FPicture.LoadFromFile("ProductLogos\\NoLogo.png");
      };
      this.imgSALogo1.SetHint($mod.arrDAdminReviewedPName[$mod.iAdminreviewedPosition - 1]);
      this.imgSALogo2.SetHint($mod.arrDAdminReviewedPName[($mod.iAdminreviewedPosition + 1) - 1]);
      this.imgSALogo3.SetHint($mod.arrDAdminReviewedPName[($mod.iAdminreviewedPosition + 2) - 1]);
      this.imgSALogo4.SetHint($mod.arrDAdminReviewedPName[($mod.iAdminreviewedPosition + 3) - 1]);
      var $tmp = $mod.arrDAdminReviewedinWishlist[$mod.iAdminreviewedPosition - 1];
      if ($tmp === true) {
        this.btnSAWishlist1.SetCaption("- Wishlist")}
       else if ($tmp === false) this.btnSAWishlist1.SetCaption("+ Wishlist");
      var $tmp1 = $mod.arrDAdminReviewedinWishlist[($mod.iAdminreviewedPosition + 1) - 1];
      if ($tmp1 === true) {
        this.btnSAWishlist2.SetCaption("- Wishlist")}
       else if ($tmp1 === false) this.btnSAWishlist2.SetCaption("+ Wishlist");
      var $tmp2 = $mod.arrDAdminReviewedinWishlist[($mod.iAdminreviewedPosition + 2) - 1];
      if ($tmp2 === true) {
        this.btnSAWishlist3.SetCaption("- Wishlist")}
       else if ($tmp2 === false) this.btnSAWishlist3.SetCaption("+ Wishlist");
      var $tmp3 = $mod.arrDAdminReviewedinWishlist[($mod.iAdminreviewedPosition + 3) - 1];
      if ($tmp3 === true) {
        this.btnSAWishlist4.SetCaption("- Wishlist")}
       else if ($tmp3 === false) this.btnSAWishlist4.SetCaption("+ Wishlist");
    };
    this.DisplayDeliveries = function () {
      this.lblSDPrice1.SetCaption(pas["System.SysUtils"].IntToStr($mod.arrDDeliveryPPrice[$mod.iDeliveriesPosition - 1]) + " Points");
      this.lblSDPrice2.SetCaption(pas["System.SysUtils"].IntToStr($mod.arrDDeliveryPPrice[($mod.iDeliveriesPosition + 1) - 1]) + " Points");
      this.lblSDPrice3.SetCaption(pas["System.SysUtils"].IntToStr($mod.arrDDeliveryPPrice[($mod.iDeliveriesPosition + 2) - 1]) + " Points");
      this.lblSDPrice4.SetCaption(pas["System.SysUtils"].IntToStr($mod.arrDDeliveryPPrice[($mod.iDeliveriesPosition + 3) - 1]) + " Points");
      if (pas["System.SysUtils"].FileExists("ProductLogos\\" + $mod.arrDDeliveryPID[$mod.iDeliveriesPosition - 1] + ".png")) {
        this.imgSDLogo1.FPicture.LoadFromFile("ProductLogos\\" + $mod.arrDDeliveryPID[$mod.iDeliveriesPosition - 1] + ".png");
      } else {
        this.imgSDLogo1.FPicture.LoadFromFile("ProductLogos\\NoLogo.png");
      };
      if (pas["System.SysUtils"].FileExists("ProductLogos\\" + $mod.arrDDeliveryPID[($mod.iDeliveriesPosition + 1) - 1] + ".png")) {
        this.imgSDLogo2.FPicture.LoadFromFile("ProductLogos\\" + $mod.arrDDeliveryPID[($mod.iDeliveriesPosition + 1) - 1] + ".png");
      } else {
        this.imgSDLogo2.FPicture.LoadFromFile("ProductLogos\\NoLogo.png");
      };
      if (pas["System.SysUtils"].FileExists("ProductLogos\\" + $mod.arrDDeliveryPID[($mod.iDeliveriesPosition + 2) - 1] + ".png")) {
        this.imgSDLogo3.FPicture.LoadFromFile("ProductLogos\\" + $mod.arrDDeliveryPID[($mod.iDeliveriesPosition + 2) - 1] + ".png");
      } else {
        this.imgSDLogo3.FPicture.LoadFromFile("ProductLogos\\NoLogo.png");
      };
      if (pas["System.SysUtils"].FileExists("ProductLogos\\" + $mod.arrDDeliveryPID[($mod.iDeliveriesPosition + 3) - 1] + ".png")) {
        this.imgSDLogo4.FPicture.LoadFromFile("ProductLogos\\" + $mod.arrDDeliveryPID[($mod.iDeliveriesPosition + 3) - 1] + ".png");
      } else {
        this.imgSDLogo4.FPicture.LoadFromFile("ProductLogos\\NoLogo.png");
      };
      this.imgSDLogo1.SetHint($mod.arrDDeliveryPName[$mod.iDeliveriesPosition - 1]);
      this.imgSDLogo2.SetHint($mod.arrDDeliveryPName[($mod.iDeliveriesPosition + 1) - 1]);
      this.imgSDLogo3.SetHint($mod.arrDDeliveryPName[($mod.iDeliveriesPosition + 2) - 1]);
      this.imgSDLogo4.SetHint($mod.arrDDeliveryPName[($mod.iDeliveriesPosition + 3) - 1]);
      var $tmp = $mod.arrDDeliveryinWishlist[$mod.iDeliveriesPosition - 1];
      if ($tmp === true) {
        this.btnSDWishlist1.SetCaption("- Wishlist")}
       else if ($tmp === false) this.btnSDWishlist1.SetCaption("+ Wishlist");
      var $tmp1 = $mod.arrDDeliveryinWishlist[($mod.iDeliveriesPosition + 1) - 1];
      if ($tmp1 === true) {
        this.btnSDWishlist2.SetCaption("- Wishlist")}
       else if ($tmp1 === false) this.btnSDWishlist2.SetCaption("+ Wishlist");
      var $tmp2 = $mod.arrDDeliveryinWishlist[($mod.iDeliveriesPosition + 2) - 1];
      if ($tmp2 === true) {
        this.btnSDWishlist3.SetCaption("- Wishlist")}
       else if ($tmp2 === false) this.btnSDWishlist3.SetCaption("+ Wishlist");
      var $tmp3 = $mod.arrDDeliveryinWishlist[($mod.iDeliveriesPosition + 3) - 1];
      if ($tmp3 === true) {
        this.btnSDWishlist4.SetCaption("- Wishlist")}
       else if ($tmp3 === false) this.btnSDWishlist4.SetCaption("+ Wishlist");
    };
    this.ViewProduct = async function (sProductID) {
      var bflag = false;
      var sSellerID = "";
      var tf = null;
      var sTfUserID = "";
      var sTFProductID = "";
      var ipos = 0;
      var arrStarsAmount = rtl.arraySetLength(null,0,5);
      var sLine = "";
      var iAmountofReviews = 0;
      var iSumOfReviews = 0;
      var iAvailableBalance = 0;
      var iPrice = 0;
      var iamountofpurchases = 0;
      var i = 0;
      var arrPendingPurchasesID = rtl.arraySetLength(null,"",1000);
      var bOwnProduct = false;
      var bCanOrder = false;
      bCanOrder = true;
      this.SwitchToProducts();
      this.adoMain.SetFiltered(false);
      this.adoMain.First();
      bflag = false;
      bOwnProduct = false;
      while (!this.adoMain.GetEof() && (bflag === false)) {
        if (this.adoMain.GetStr("ProductID") === sProductID) {
          bflag = true;
          if (this.adoMain.GetStr("SellerID") === $mod.sCurrentUserKey) {
            bOwnProduct = true;
            bCanOrder = false;
            this.btnVPEditProduct.SetVisible(true);
            this.btnVPWriteReview.SetEnabled(false);
            this.btnVPWishList.SetEnabled(false);
            this.lblVPOrder.SetEnabled(false);
          };
        } else this.adoMain.Next();
      };
      $mod.sCurrentProductID = sProductID;
      this.scrlbxVPInfo.VertScrollBar.SetP(0);
      this.btnVPWishList.SetCaption("Add to Wishlist");
      if (pas["System.SysUtils"].FileExists("Wishlists.txt")) {
        pas["System.SysUtils"].AssignFile({get: function () {
            return tf;
          }, set: function (v) {
            tf = v;
          }},"Wishlists.txt");
        pas["System.SysUtils"].Reset(tf);
        while (!pas["System.SysUtils"].Eof(tf)) {
          pas["System.SysUtils"].Readln(tf,{get: function () {
              return sLine;
            }, set: function (v) {
              sLine = v;
            }});
          ipos = pas.System.Pos("*",sLine);
          sTfUserID = pas.System.Copy(sLine,1,ipos - 1);
          if (sTfUserID === $mod.sCurrentUserKey) {
            pas.System.Delete({get: function () {
                return sLine;
              }, set: function (v) {
                sLine = v;
              }},1,ipos);
            sTFProductID = sLine;
            if (sTFProductID === $mod.sCurrentProductID) {
              this.btnVPWishList.SetCaption("Remove from Wishlist");
            };
          };
        };
      };
      pas["System.SysUtils"].CloseFile(tf);
      if (pas["System.SysUtils"].FileExists("ProductLogos\\" + sProductID + ".png")) {
        this.imgVPLogo.FPicture.LoadFromFile("ProductLogos\\" + sProductID + ".png")}
       else this.imgVPLogo.FPicture.LoadFromFile("ProductLogos\\NoLogo.png");
      iPrice = this.adoMain.GetInt("Price");
      sSellerID = this.adoMain.GetStr("SellerID");
      this.lblVPName.SetCaption(this.adoMain.GetStr("ItemName"));
      this.lblVPDeliveryTime.SetCaption("Delivery time: " + pas["System.SysUtils"].IntToStr(this.adoMain.GetInt("DeliveryTime")) + " hours");
      this.lblCurrentSellerID.SetCaption(this.adoMain.GetStr("SellerID"));
      this.lblVPStock.SetCaption("In stock: " + pas["System.SysUtils"].IntToStr(this.adoMain.GetInt("Stock")));
      this.lblVPOrder.SetHint("");
      if (this.adoMain.GetInt("Stock") === 0) {
        this.lblVPOrder.SetHint("No stock");
        this.lblVPOrder.SetEnabled(false);
        bCanOrder = false;
        (await pas["Vcl.Dialogs"].ShowMessage("This product doesn't have any stock left"));
        this.lblVPOrder.SetHint("No stock available");
      };
      this.lblVPLocation.SetCaption("Location: " + this.adoMain.GetStr("ProductLocation"));
      this.lblVPPrice.SetCaption("Price: " + pas["System.SysUtils"].IntToStr(this.adoMain.GetInt("Price")));
      this.lblVPEcoScore.SetCaption(pas["System.SysUtils"].IntToStr(this.adoMain.GetInt("EcoValue")));
      if (this.adoMain.GetInt("Ecovalue") === -1) {
        this.lblVPEcoScore.SetCaption("Pending review");
        this.imgVPEcoScore.FPicture.LoadFromFile("0stars.png");
      } else this.imgVPEcoScore.FPicture.LoadFromFile(pas["System.SysUtils"].IntToStr(this.adoMain.GetInt("EcoValue")) + "Stars.png");
      this.memVPDescription.Lines.Clear();
      if (!pas["System.SysUtils"].FileExists("ProductDescriptions\\" + sProductID + ".txt")) {
        this.memVPDescription.Lines.Add("No description");
      } else {
        pas["System.SysUtils"].AssignFile({get: function () {
            return tf;
          }, set: function (v) {
            tf = v;
          }},"ProductDescriptions\\" + sProductID + ".txt");
        pas["System.SysUtils"].Reset(tf);
        while (!pas["System.SysUtils"].Eof(tf)) {
          pas["System.SysUtils"].Readln(tf,{get: function () {
              return sLine;
            }, set: function (v) {
              sLine = v;
            }});
          this.memVPDescription.Lines.Add(sLine);
        };
        pas["System.SysUtils"].CloseFile(tf);
        this.memVPDescription.Lines.SetLine(0,this.memVPDescription.Lines.GetLine(0));
      };
      if (!pas["System.SysUtils"].FileExists("ProductReviews\\" + sProductID + ".txt")) {
        this.pbVP1Stars.SetPos(0);
        this.pbVP2Stars.SetPos(0);
        this.pbVP3Stars.SetPos(0);
        this.pbVP4Stars.SetPos(0);
        this.pbVP5Stars.SetPos(0);
        this.lblVP1Stars.SetCaption("1 Stars: 0");
        this.lblVP2Stars.SetCaption("2 Stars: 0");
        this.lblVP3Stars.SetCaption("3 Stars: 0");
        this.lblVP4Stars.SetCaption("4 Stars: 0");
        this.lblVP5Stars.SetCaption("5 Stars: 0");
        this.lblVPReviewScore.SetCaption("No reviews");
        this.imgVPReviewScore.FPicture.LoadFromFile("0stars.png");
      } else {
        iSumOfReviews = 0;
        iAmountofReviews = 0;
        pas["System.SysUtils"].AssignFile({get: function () {
            return tf;
          }, set: function (v) {
            tf = v;
          }},"ProductReviews\\" + sProductID + ".txt");
        pas["System.SysUtils"].Reset(tf);
        while (!pas["System.SysUtils"].Eof(tf)) {
          pas["System.SysUtils"].Readln(tf,{get: function () {
              return sLine;
            }, set: function (v) {
              sLine = v;
            }});
          arrStarsAmount[pas["System.SysUtils"].StrToInt(sLine.charAt(0)) - 1] += 1;
          iAmountofReviews += 1;
          iSumOfReviews = iSumOfReviews + pas["System.SysUtils"].StrToInt(sLine.charAt(0));
        };
        pas["System.SysUtils"].CloseFile(tf);
        this.lblVP1Stars.SetCaption("1 Stars: " + pas["System.SysUtils"].IntToStr(arrStarsAmount[0]));
        this.lblVP2Stars.SetCaption("2 Stars: " + pas["System.SysUtils"].IntToStr(arrStarsAmount[1]));
        this.lblVP3Stars.SetCaption("3 Stars: " + pas["System.SysUtils"].IntToStr(arrStarsAmount[2]));
        this.lblVP4Stars.SetCaption("4 Stars: " + pas["System.SysUtils"].IntToStr(arrStarsAmount[3]));
        this.lblVP5Stars.SetCaption("5 Stars: " + pas["System.SysUtils"].IntToStr(arrStarsAmount[4]));
        this.pbVP1Stars.SetPos(Math.round((arrStarsAmount[0] / iAmountofReviews) * 100));
        this.pbVP2Stars.SetPos(Math.round((arrStarsAmount[1] / iAmountofReviews) * 100));
        this.pbVP3Stars.SetPos(Math.round((arrStarsAmount[2] / iAmountofReviews) * 100));
        this.pbVP4Stars.SetPos(Math.round((arrStarsAmount[3] / iAmountofReviews) * 100));
        this.pbVP5Stars.SetPos(Math.round((arrStarsAmount[4] / iAmountofReviews) * 100));
        this.lblVPReviewScore.SetCaption(pas["System.SysUtils"].FloatToStrF(iSumOfReviews / iAmountofReviews,pas["System.SysUtils"].TFloatFormat.ffFixed,10,1));
        this.imgVPReviewScore.FPicture.LoadFromFile(pas["System.SysUtils"].IntToStr(Math.round(iSumOfReviews / iAmountofReviews)) + "Stars.png");
      };
      this.SwitchToUsers();
      this.adoMain.First();
      bflag = false;
      while (!this.adoMain.GetEof()) {
        if (this.adoMain.GetStr("UserID") === sSellerID) {
          this.lblVPSeller.SetCaption("Seller: " + this.adoMain.GetStr("Username"));
        } else if (this.adoMain.GetStr("UserID") === $mod.sCurrentUserKey) {
          iAvailableBalance = this.adoMain.GetInt("StorePoints");
        };
        this.adoMain.Next();
      };
      if ((bOwnProduct === false) && ($mod.sCurrentUserType !== "A")) {
        this.SwitchToTransactions();
        this.adoMain.SetFiltered(false);
        this.adoMain.SetFilter("(BuyerID = " + pas["System.SysUtils"].QuotedStr($mod.sCurrentUserKey) + ") AND (Transactionstatus = 'Pending')");
        this.adoMain.SetFiltered(true);
        this.adoMain.SetSort("ProductID ASC");
        iamountofpurchases = this.adoMain.GetCount();
        this.adoMain.First();
        for (var $l = 1, $end = iamountofpurchases; $l <= $end; $l++) {
          i = $l;
          arrPendingPurchasesID[i - 1] = this.adoMain.GetStr("ProductID");
          this.adoMain.Next();
        };
        this.SwitchToProducts();
        for (var $l1 = 1, $end1 = iamountofpurchases; $l1 <= $end1; $l1++) {
          i = $l1;
          this.adoMain.First();
          bflag = false;
          while (!this.adoMain.GetEof() && (bflag === false)) {
            if (this.adoMain.GetStr("ProductID") === arrPendingPurchasesID[i - 1]) {
              iAvailableBalance = iAvailableBalance - this.adoMain.GetInt("Price");
              bflag = true;
            } else this.adoMain.Next();
          };
        };
        if (iAvailableBalance >= iPrice) {
          this.lblVPAvailableBalance.Font.SetColor(32768);
        } else {
          this.lblVPAvailableBalance.Font.SetColor(255);
          this.lblVPOrder.SetHint("Available balance too small to order Product");
          bCanOrder = false;
        };
        this.lblVPAvailableBalance.SetCaption("Available Balance: " + pas["System.SysUtils"].IntToStr(iAvailableBalance) + " points");
      };
      if ($mod.sCurrentUserType === "A") {
        this.btnVPWishList.SetEnabled(false);
        this.lblVPOrder.SetEnabled(false);
        this.lblVPAvailableBalance.SetVisible(false);
        this.btnVPWriteReview.SetEnabled(true);
        this.btnVPWriteReview.SetCaption("Calculate eco score");
      } else {
        this.btnVPWriteReview.SetCaption("Write Review");
        this.btnVPEditProduct.SetVisible(false);
        this.lblVPAvailableBalance.SetVisible(true);
        if (bOwnProduct === true) {
          this.lblVPOrder.SetEnabled(false);
          this.btnVPEditProduct.SetVisible(true);
          this.lblVPOrder.SetHint("Can't order your own product");
          this.btnVPWriteReview.SetEnabled(false);
          this.lblVPAvailableBalance.SetVisible(false);
        } else {
          this.btnVPWishList.SetEnabled(true);
          this.btnVPWriteReview.SetEnabled(true);
          this.lblVPAvailableBalance.SetVisible(true);
          if (bCanOrder === false) {
            this.lblVPOrder.SetEnabled(false);
          } else {
            this.lblVPOrder.SetEnabled(true);
            this.lblVPOrder.SetHint("Click to order product");
          };
        };
      };
      this.pcMain.SetActivePage(this.tsViewProduct);
    };
    this.StorelistedProducts = async function (sCategory, sOrderCategory, sOrderType) {
      var iMinPrice = 0;
      var iMaxPrice = 0;
      var iCount = 0;
      var sLine = "";
      var tf1 = null;
      var tf2 = null;
      var ipos = 0;
      var sWishlistLine = "";
      var sTfUserID = "";
      var sTFProductID = "";
      var rAverageScore = 0.0;
      var iTotalScore = 0;
      var i = 0;
      var k = 0;
      var bflag = false;
      this.SwitchToProducts();
      this.adoMain.SetFiltered(false);
      if (sCategory === "Wishlist") {
        if (!pas["System.SysUtils"].FileExists("Wishlists.txt")) {
          (await pas["Vcl.Dialogs"].ShowMessage("Wishlists are not currently working, try another option"));
          return;
        };
        pas["System.SysUtils"].AssignFile({get: function () {
            return tf1;
          }, set: function (v) {
            tf1 = v;
          }},"wishlists.txt");
        pas["System.SysUtils"].Reset(tf1);
        i = 1;
        k = 0;
        while (!pas["System.SysUtils"].Eof(tf1)) {
          pas["System.SysUtils"].Readln(tf1,{get: function () {
              return sWishlistLine;
            }, set: function (v) {
              sWishlistLine = v;
            }});
          ipos = pas.System.Pos("*",sWishlistLine);
          sTfUserID = pas.System.Copy(sWishlistLine,1,ipos - 1);
          if (sTfUserID === $mod.sCurrentUserKey) {
            k += 1;
            pas.System.Delete({get: function () {
                return sWishlistLine;
              }, set: function (v) {
                sWishlistLine = v;
              }},1,ipos);
            sTFProductID = sWishlistLine;
            this.adoMain.SetFilter("ProductID = " + pas["System.SysUtils"].QuotedStr(sTFProductID));
            this.adoMain.SetFiltered(true);
            $mod.arrLPKey[k - 1] = sTFProductID;
            $mod.arrLPPrice[k - 1] = this.adoMain.GetInt("Price");
            $mod.arrLPName[k - 1] = this.adoMain.GetStr("itemname");
            $mod.arrLPStock[k - 1] = this.adoMain.GetInt("Stock");
            $mod.arrLPinWishlist[k - 1] = true;
            if (!pas["System.SysUtils"].FileExists("ProductReviews\\" + $mod.arrLPKey[k - 1] + ".txt")) {
              $mod.arrLPScore[k - 1] = 0;
            } else {
              iTotalScore = 0;
              pas.Reviews_u.ireviewamount = 0;
              pas["System.SysUtils"].AssignFile({get: function () {
                  return tf2;
                }, set: function (v) {
                  tf2 = v;
                }},"ProductReviews\\" + $mod.arrLPKey[k - 1] + ".txt");
              pas["System.SysUtils"].Reset(tf2);
              while (!pas["System.SysUtils"].Eof(tf2)) {
                pas["System.SysUtils"].Readln(tf2,{get: function () {
                    return sLine;
                  }, set: function (v) {
                    sLine = v;
                  }});
                iTotalScore = iTotalScore + pas["System.SysUtils"].StrToInt(sLine.charAt(0));
                pas.Reviews_u.ireviewamount += 1;
              };
              pas["System.SysUtils"].CloseFile(tf2);
              rAverageScore = iTotalScore / pas.Reviews_u.ireviewamount;
              $mod.arrLPScore[k - 1] = rAverageScore;
            };
            i += 1;
          };
        };
        pas["System.SysUtils"].CloseFile(tf1);
        $mod.iAmountToList = k;
        return;
      } else if (sCategory === "Admin-Reviewed Products") {
        this.adoMain.SetFilter("(EcoValue > 0) ");
        this.adoMain.SetFiltered(true);
      } else if (sCategory === "My Products") {
        this.adoMain.SetFilter("(SellerID = " + pas["System.SysUtils"].QuotedStr($mod.sCurrentUserKey) + ")");
        this.adoMain.SetFiltered(true);
      } else if (sCategory === "Price Range") {
        iMinPrice = this.sedLPMoreThan.GetV();
        iMaxPrice = this.sedLPLessThan.GetV();
        this.adoMain.SetFilter("(Price >= " + pas["System.SysUtils"].IntToStr(iMinPrice) + ") AND (Price <= " + pas["System.SysUtils"].IntToStr(iMaxPrice) + ") ");
        this.adoMain.SetFiltered(true);
      } else if (sCategory === "Search") {
        this.adoMain.SetFilter("(Itemname LIKE %" + sOrderCategory + "%) ");
        this.adoMain.SetFiltered(true);
        sOrderCategory = "Price";
      } else {
        this.adoMain.SetFiltered(false);
      };
      $mod.iAmountToList = this.adoMain.GetCount();
      this.adoMain.SetSort(sOrderCategory + " " + sOrderType);
      this.adoMain.First();
      iCount = 1;
      while (!this.adoMain.GetEof()) {
        $mod.arrLPKey[iCount - 1] = this.adoMain.GetStr("ProductID");
        $mod.arrLPName[iCount - 1] = this.adoMain.GetStr("ItemName");
        $mod.arrLPPrice[iCount - 1] = this.adoMain.GetInt("Price");
        $mod.arrLPStock[iCount - 1] = this.adoMain.GetInt("Stock");
        if (!pas["System.SysUtils"].FileExists("ProductReviews\\" + $mod.arrLPKey[iCount - 1] + ".txt")) {
          $mod.arrLPScore[iCount - 1] = 0;
        } else {
          iTotalScore = 0;
          pas.Reviews_u.ireviewamount = 0;
          pas["System.SysUtils"].AssignFile({get: function () {
              return tf1;
            }, set: function (v) {
              tf1 = v;
            }},"ProductReviews\\" + $mod.arrLPKey[iCount - 1] + ".txt");
          pas["System.SysUtils"].Reset(tf1);
          while (!pas["System.SysUtils"].Eof(tf1)) {
            pas["System.SysUtils"].Readln(tf1,{get: function () {
                return sLine;
              }, set: function (v) {
                sLine = v;
              }});
            iTotalScore = iTotalScore + pas["System.SysUtils"].StrToInt(sLine.charAt(0));
            pas.Reviews_u.ireviewamount += 1;
          };
          pas["System.SysUtils"].CloseFile(tf1);
          rAverageScore = iTotalScore / pas.Reviews_u.ireviewamount;
          $mod.arrLPScore[iCount - 1] = rAverageScore;
        };
        pas["System.SysUtils"].AssignFile({get: function () {
            return tf1;
          }, set: function (v) {
            tf1 = v;
          }},"Wishlists.txt");
        pas["System.SysUtils"].Reset(tf1);
        bflag = false;
        while (!pas["System.SysUtils"].Eof(tf1) && (bflag === false)) {
          pas["System.SysUtils"].Readln(tf1,{get: function () {
              return sLine;
            }, set: function (v) {
              sLine = v;
            }});
          ipos = pas.System.Pos("*",sLine);
          sTfUserID = pas.System.Copy(sLine,1,ipos - 1);
          if (sTfUserID === $mod.sCurrentUserKey) {
            pas.System.Delete({get: function () {
                return sLine;
              }, set: function (v) {
                sLine = v;
              }},1,ipos);
            sTFProductID = sLine;
            if (sTFProductID === $mod.arrLPKey[iCount - 1]) {
              bflag = true;
            };
          };
        };
        pas["System.SysUtils"].CloseFile(tf1);
        $mod.arrLPinWishlist[iCount - 1] = bflag;
        iCount += 1;
        this.adoMain.Next();
      };
    };
    this.DisplayListedProducts = async function (iListPosition) {
      var tf = null;
      var sLine = "";
      this.imgLPLogo1.FPicture.LoadFromFile("ProductLogos\\NoLogo.png");
      this.lblLPName1.SetCaption("<No Product>");
      this.lblLPPrice1.SetCaption("------");
      this.memLPDescription1.Lines.Clear();
      this.memLPDescription1.Lines.Add("Description: ");
      this.lblLPScore1.SetCaption("--");
      this.btnLPView1.SetEnabled(false);
      this.lblLPStock1.SetCaption("Stock: --");
      this.btnLPWishlist1.SetEnabled(false);
      this.imgLPLogo2.FPicture.LoadFromFile("ProductLogos\\NoLogo.png");
      this.lblLPName2.SetCaption("<No Product>");
      this.lblLPPrice2.SetCaption("------");
      this.memLPDescription2.Lines.Clear();
      this.memLPDescription2.Lines.Add("Description: ");
      this.lblLPScore2.SetCaption("--");
      this.btnLPView2.SetEnabled(false);
      this.lblLPStock2.SetCaption("Stock: --");
      this.btnLPWishlist2.SetEnabled(false);
      this.imgLPLogo3.FPicture.LoadFromFile("ProductLogos\\NoLogo.png");
      this.lblLPName3.SetCaption("<No Product>");
      this.lblLPPrice3.SetCaption("------");
      this.memLPDescription3.Lines.Clear();
      this.memLPDescription3.Lines.Add("Description: ");
      this.lblLPScore3.SetCaption("--");
      this.btnLPView3.SetEnabled(false);
      this.lblLPStock3.SetCaption("Stock: --");
      this.btnLPWishlist3.SetEnabled(false);
      this.imgLPLogo4.FPicture.LoadFromFile("ProductLogos\\NoLogo.png");
      this.lblLPName4.SetCaption("<No Product>");
      this.lblLPPrice4.SetCaption("------");
      this.memLPDescription4.Lines.Clear();
      this.memLPDescription4.Lines.Add("Description: ");
      this.lblLPScore4.SetCaption("--");
      this.btnLPView4.SetEnabled(false);
      this.lblLPStock4.SetCaption("Stock: --");
      this.btnLPWishlist4.SetEnabled(false);
      this.cbxLPSortBy.SetIdx(-1);
      this.rgpLPSortType.SetIdx(-1);
      this.cbxLPCategory.SetIdx(-1);
      this.cbxLPSortBy.SetText("<Sort By>");
      this.cbxLPCategory.SetText("<Choose Category>");
      if ($mod.iAmountToList === 0) {
        (await pas["Vcl.Dialogs"].ShowMessage("No Products fit these requirements"));
        return;
      } else if ($mod.iAmountToList === 1) {
        if (pas["System.SysUtils"].FileExists("ProductLogos\\" + $mod.arrLPKey[iListPosition - 1] + ".png")) {
          this.imgLPLogo1.FPicture.LoadFromFile("ProductLogos\\" + $mod.arrLPKey[iListPosition - 1] + ".png")}
         else this.imgLPLogo1.FPicture.LoadFromFile("ProductLogos\\NoLogo.png");
        this.lblLPName1.SetCaption($mod.arrLPName[iListPosition - 1]);
        this.lblLPPrice1.SetCaption(pas["System.SysUtils"].IntToStr($mod.arrLPPrice[iListPosition - 1]));
        this.lblLPStock1.SetCaption("Stock: " + pas["System.SysUtils"].IntToStr($mod.arrLPStock[iListPosition - 1]));
        this.btnLPWishlist1.SetEnabled(true);
        if ($mod.arrLPinWishlist[iListPosition - 1] === true) {
          this.btnLPWishlist1.SetCaption("- Wishlist");
          this.btnLPWishlist1.SetHint("Remove product from wishlist");
        } else {
          this.btnLPWishlist1.SetCaption("+ Wishlist");
          this.btnLPWishlist1.SetHint("Add product to wishlist");
        };
        this.memLPDescription1.Lines.Clear();
        if (!pas["System.SysUtils"].FileExists("ProductDescriptions\\" + $mod.arrLPKey[iListPosition - 1] + ".txt")) {
          this.memLPDescription1.Lines.Add("No Description");
        } else {
          pas["System.SysUtils"].AssignFile({get: function () {
              return tf;
            }, set: function (v) {
              tf = v;
            }},"ProductDescriptions\\" + $mod.arrLPKey[iListPosition - 1] + ".txt");
          pas["System.SysUtils"].Reset(tf);
          while (!pas["System.SysUtils"].Eof(tf)) {
            pas["System.SysUtils"].Readln(tf,{get: function () {
                return sLine;
              }, set: function (v) {
                sLine = v;
              }});
            this.memLPDescription1.Lines.Add(sLine);
          };
          pas["System.SysUtils"].CloseFile(tf);
        };
        this.lblLPScore1.SetCaption(pas["System.SysUtils"].FloatToStrF($mod.arrLPScore[iListPosition - 1],pas["System.SysUtils"].TFloatFormat.ffFixed,10,1));
        this.btnLPView1.SetEnabled(true);
        this.memLPDescription1.Lines.SetLine(0,this.memLPDescription1.Lines.GetLine(0));
        this.pnlLPProduct1.Refresh();
      } else if ($mod.iAmountToList === 2) {
        if (pas["System.SysUtils"].FileExists("ProductLogos\\" + $mod.arrLPKey[iListPosition - 1] + ".png")) {
          this.imgLPLogo1.FPicture.LoadFromFile("ProductLogos\\" + $mod.arrLPKey[iListPosition - 1] + ".png")}
         else this.imgLPLogo1.FPicture.LoadFromFile("ProductLogos\\NoLogo.png");
        this.lblLPName1.SetCaption($mod.arrLPName[iListPosition - 1]);
        this.lblLPPrice1.SetCaption(pas["System.SysUtils"].IntToStr($mod.arrLPPrice[iListPosition - 1]));
        this.lblLPStock1.SetCaption("Stock: " + pas["System.SysUtils"].IntToStr($mod.arrLPStock[iListPosition - 1]));
        this.btnLPWishlist1.SetEnabled(true);
        if ($mod.arrLPinWishlist[iListPosition - 1] === true) {
          this.btnLPWishlist1.SetCaption("- Wishlist");
          this.btnLPWishlist1.SetHint("Remove product from wishlist");
        } else {
          this.btnLPWishlist1.SetCaption("+ Wishlist");
          this.btnLPWishlist1.SetHint("Add product to wishlist");
        };
        this.memLPDescription1.Lines.Clear();
        if (!pas["System.SysUtils"].FileExists("ProductDescriptions\\" + $mod.arrLPKey[iListPosition - 1] + ".txt")) {
          this.memLPDescription1.Lines.Add("No Description");
        } else {
          pas["System.SysUtils"].AssignFile({get: function () {
              return tf;
            }, set: function (v) {
              tf = v;
            }},"ProductDescriptions\\" + $mod.arrLPKey[iListPosition - 1] + ".txt");
          pas["System.SysUtils"].Reset(tf);
          while (!pas["System.SysUtils"].Eof(tf)) {
            pas["System.SysUtils"].Readln(tf,{get: function () {
                return sLine;
              }, set: function (v) {
                sLine = v;
              }});
            this.memLPDescription1.Lines.Add(sLine);
          };
          pas["System.SysUtils"].CloseFile(tf);
        };
        this.lblLPScore1.SetCaption(pas["System.SysUtils"].FloatToStrF($mod.arrLPScore[iListPosition - 1],pas["System.SysUtils"].TFloatFormat.ffFixed,10,1));
        this.btnLPView1.SetEnabled(true);
        this.memLPDescription1.Lines.SetLine(0,this.memLPDescription1.Lines.GetLine(0));
        this.pnlLPProduct1.Refresh();
        if (pas["System.SysUtils"].FileExists("ProductLogos\\" + $mod.arrLPKey[(iListPosition + 1) - 1] + ".png")) {
          this.imgLPLogo2.FPicture.LoadFromFile("ProductLogos\\" + $mod.arrLPKey[(iListPosition + 1) - 1] + ".png")}
         else this.imgLPLogo2.FPicture.LoadFromFile("ProductLogos\\NoLogo.png");
        this.lblLPName2.SetCaption($mod.arrLPName[(iListPosition + 1) - 1]);
        this.lblLPPrice2.SetCaption(pas["System.SysUtils"].IntToStr($mod.arrLPPrice[(iListPosition + 1) - 1]));
        this.lblLPStock2.SetCaption("Stock: " + pas["System.SysUtils"].IntToStr($mod.arrLPStock[(iListPosition + 1) - 1]));
        this.btnLPWishlist2.SetEnabled(true);
        if ($mod.arrLPinWishlist[(iListPosition + 1) - 1] === true) {
          this.btnLPWishlist2.SetCaption("- Wishlist");
          this.btnLPWishlist2.SetHint("Remove product from wishlist");
        } else {
          this.btnLPWishlist2.SetCaption("+ Wishlist");
          this.btnLPWishlist2.SetHint("Add product to wishlist");
        };
        this.memLPDescription2.Lines.Clear();
        if (!pas["System.SysUtils"].FileExists("ProductDescriptions\\" + $mod.arrLPKey[(iListPosition + 1) - 1] + ".txt")) {
          this.memLPDescription2.Lines.Add("No Description");
        } else {
          pas["System.SysUtils"].AssignFile({get: function () {
              return tf;
            }, set: function (v) {
              tf = v;
            }},"ProductDescriptions\\" + $mod.arrLPKey[(iListPosition + 1) - 1] + ".txt");
          pas["System.SysUtils"].Reset(tf);
          while (!pas["System.SysUtils"].Eof(tf)) {
            pas["System.SysUtils"].Readln(tf,{get: function () {
                return sLine;
              }, set: function (v) {
                sLine = v;
              }});
            this.memLPDescription2.Lines.Add(sLine);
          };
          pas["System.SysUtils"].CloseFile(tf);
        };
        this.lblLPScore2.SetCaption(pas["System.SysUtils"].FloatToStrF($mod.arrLPScore[(iListPosition + 1) - 1],pas["System.SysUtils"].TFloatFormat.ffFixed,10,1));
        this.btnLPView2.SetEnabled(true);
        this.memLPDescription2.Lines.SetLine(0,this.memLPDescription2.Lines.GetLine(0));
        this.pnlLPProduct2.Refresh();
      };
      if ($mod.iAmountToList === 3) {
        if (pas["System.SysUtils"].FileExists("ProductLogos\\" + $mod.arrLPKey[iListPosition - 1] + ".png")) {
          this.imgLPLogo1.FPicture.LoadFromFile("ProductLogos\\" + $mod.arrLPKey[iListPosition - 1] + ".png")}
         else this.imgLPLogo1.FPicture.LoadFromFile("ProductLogos\\NoLogo.png");
        this.lblLPName1.SetCaption($mod.arrLPName[iListPosition - 1]);
        this.lblLPPrice1.SetCaption(pas["System.SysUtils"].IntToStr($mod.arrLPPrice[iListPosition - 1]) + " Points");
        this.lblLPStock1.SetCaption("Stock: " + pas["System.SysUtils"].IntToStr($mod.arrLPStock[iListPosition - 1]));
        this.btnLPWishlist1.SetEnabled(true);
        if ($mod.arrLPinWishlist[iListPosition - 1] === true) {
          this.btnLPWishlist1.SetCaption("- Wishlist");
          this.btnLPWishlist1.SetHint("Remove product from wishlist");
        } else {
          this.btnLPWishlist1.SetCaption("+ Wishlist");
          this.btnLPWishlist1.SetHint("Add product to wishlist");
        };
        this.memLPDescription1.Lines.Clear();
        if (!pas["System.SysUtils"].FileExists("ProductDescriptions\\" + $mod.arrLPKey[iListPosition - 1] + ".txt")) {
          this.memLPDescription1.Lines.Add("No Description");
        } else {
          pas["System.SysUtils"].AssignFile({get: function () {
              return tf;
            }, set: function (v) {
              tf = v;
            }},"ProductDescriptions\\" + $mod.arrLPKey[iListPosition - 1] + ".txt");
          pas["System.SysUtils"].Reset(tf);
          while (!pas["System.SysUtils"].Eof(tf)) {
            pas["System.SysUtils"].Readln(tf,{get: function () {
                return sLine;
              }, set: function (v) {
                sLine = v;
              }});
            this.memLPDescription1.Lines.Add(sLine);
          };
          pas["System.SysUtils"].CloseFile(tf);
        };
        this.lblLPScore1.SetCaption(pas["System.SysUtils"].FloatToStrF($mod.arrLPScore[iListPosition - 1],pas["System.SysUtils"].TFloatFormat.ffFixed,10,1));
        this.btnLPView1.SetEnabled(true);
        this.memLPDescription1.Lines.SetLine(0,this.memLPDescription1.Lines.GetLine(0));
        this.pnlLPProduct1.Refresh();
        if (pas["System.SysUtils"].FileExists("ProductLogos\\" + $mod.arrLPKey[(iListPosition + 1) - 1] + ".png")) {
          this.imgLPLogo2.FPicture.LoadFromFile("ProductLogos\\" + $mod.arrLPKey[(iListPosition + 1) - 1] + ".png")}
         else this.imgLPLogo2.FPicture.LoadFromFile("ProductLogos\\NoLogo.png");
        this.lblLPName2.SetCaption($mod.arrLPName[(iListPosition + 1) - 1]);
        this.lblLPPrice2.SetCaption(pas["System.SysUtils"].IntToStr($mod.arrLPPrice[(iListPosition + 1) - 1]) + " Points");
        this.lblLPStock2.SetCaption("Stock: " + pas["System.SysUtils"].IntToStr($mod.arrLPStock[(iListPosition + 1) - 1]));
        this.btnLPWishlist2.SetEnabled(true);
        if ($mod.arrLPinWishlist[(iListPosition + 1) - 1] === true) {
          this.btnLPWishlist2.SetCaption("- Wishlist");
          this.btnLPWishlist2.SetHint("Remove product from wishlist");
        } else {
          this.btnLPWishlist2.SetCaption("+ Wishlist");
          this.btnLPWishlist2.SetHint("Add product to wishlist");
        };
        this.memLPDescription2.Lines.Clear();
        if (!pas["System.SysUtils"].FileExists("ProductDescriptions\\" + $mod.arrLPKey[(iListPosition + 1) - 1] + ".txt")) {
          this.memLPDescription2.Lines.Add("No Description");
        } else {
          pas["System.SysUtils"].AssignFile({get: function () {
              return tf;
            }, set: function (v) {
              tf = v;
            }},"ProductDescriptions\\" + $mod.arrLPKey[(iListPosition + 1) - 1] + ".txt");
          pas["System.SysUtils"].Reset(tf);
          while (!pas["System.SysUtils"].Eof(tf)) {
            pas["System.SysUtils"].Readln(tf,{get: function () {
                return sLine;
              }, set: function (v) {
                sLine = v;
              }});
            this.memLPDescription2.Lines.Add(sLine);
          };
          pas["System.SysUtils"].CloseFile(tf);
        };
        this.lblLPScore2.SetCaption(pas["System.SysUtils"].FloatToStrF($mod.arrLPScore[(iListPosition + 1) - 1],pas["System.SysUtils"].TFloatFormat.ffFixed,10,1));
        this.btnLPView2.SetEnabled(true);
        this.memLPDescription2.Lines.SetLine(0,this.memLPDescription2.Lines.GetLine(0));
        this.pnlLPProduct2.Refresh();
        if (pas["System.SysUtils"].FileExists("ProductLogos\\" + $mod.arrLPKey[(iListPosition + 2) - 1] + ".png")) {
          this.imgLPLogo3.FPicture.LoadFromFile("ProductLogos\\" + $mod.arrLPKey[(iListPosition + 2) - 1] + ".png")}
         else this.imgLPLogo3.FPicture.LoadFromFile("ProductLogos\\NoLogo.png");
        this.lblLPName3.SetCaption($mod.arrLPName[(iListPosition + 2) - 1]);
        this.lblLPPrice3.SetCaption(pas["System.SysUtils"].IntToStr($mod.arrLPPrice[(iListPosition + 2) - 1]) + " Points");
        this.lblLPStock3.SetCaption("Stock: " + pas["System.SysUtils"].IntToStr($mod.arrLPStock[(iListPosition + 2) - 1]));
        this.btnLPWishlist3.SetEnabled(true);
        if ($mod.arrLPinWishlist[(iListPosition + 2) - 1] === true) {
          this.btnLPWishlist3.SetCaption("- Wishlist");
          this.btnLPWishlist3.SetHint("Remove product from wishlist");
        } else {
          this.btnLPWishlist3.SetCaption("+ Wishlist");
          this.btnLPWishlist3.SetHint("Add product to wishlist");
        };
        this.memLPDescription3.Lines.Clear();
        if (!pas["System.SysUtils"].FileExists("ProductDescriptions\\" + $mod.arrLPKey[(iListPosition + 2) - 1] + ".txt")) {
          this.memLPDescription3.Lines.Add("No Description");
        } else {
          pas["System.SysUtils"].AssignFile({get: function () {
              return tf;
            }, set: function (v) {
              tf = v;
            }},"ProductDescriptions\\" + $mod.arrLPKey[(iListPosition + 2) - 1] + ".txt");
          pas["System.SysUtils"].Reset(tf);
          while (!pas["System.SysUtils"].Eof(tf)) {
            pas["System.SysUtils"].Readln(tf,{get: function () {
                return sLine;
              }, set: function (v) {
                sLine = v;
              }});
            this.memLPDescription3.Lines.Add(sLine);
          };
          pas["System.SysUtils"].CloseFile(tf);
        };
        this.lblLPScore3.SetCaption(pas["System.SysUtils"].FloatToStrF($mod.arrLPScore[(iListPosition + 2) - 1],pas["System.SysUtils"].TFloatFormat.ffFixed,10,1));
        this.btnLPView3.SetEnabled(true);
        this.memLPDescription3.Lines.SetLine(0,this.memLPDescription3.Lines.GetLine(0));
        this.pnlLPProduct3.Refresh();
      };
      if ($mod.iAmountToList >= 4) {
        if (pas["System.SysUtils"].FileExists("ProductLogos\\" + $mod.arrLPKey[iListPosition - 1] + ".png")) {
          this.imgLPLogo1.FPicture.LoadFromFile("ProductLogos\\" + $mod.arrLPKey[iListPosition - 1] + ".png")}
         else this.imgLPLogo1.FPicture.LoadFromFile("ProductLogos\\NoLogo.png");
        this.lblLPName1.SetCaption($mod.arrLPName[iListPosition - 1]);
        this.lblLPPrice1.SetCaption(pas["System.SysUtils"].IntToStr($mod.arrLPPrice[iListPosition - 1]) + " Points");
        this.lblLPStock1.SetCaption("Stock: " + pas["System.SysUtils"].IntToStr($mod.arrLPStock[iListPosition - 1]));
        this.btnLPWishlist1.SetEnabled(true);
        if ($mod.arrLPinWishlist[iListPosition - 1] === true) {
          this.btnLPWishlist1.SetCaption("- Wishlist");
          this.btnLPWishlist1.SetHint("Remove product from wishlist");
        } else {
          this.btnLPWishlist1.SetCaption("+ Wishlist");
          this.btnLPWishlist1.SetHint("Add product to wishlist");
        };
        this.memLPDescription1.Lines.Clear();
        if (!pas["System.SysUtils"].FileExists("ProductDescriptions\\" + $mod.arrLPKey[iListPosition - 1] + ".txt")) {
          this.memLPDescription1.Lines.Add("No Description");
        } else {
          pas["System.SysUtils"].AssignFile({get: function () {
              return tf;
            }, set: function (v) {
              tf = v;
            }},"ProductDescriptions\\" + $mod.arrLPKey[iListPosition - 1] + ".txt");
          pas["System.SysUtils"].Reset(tf);
          while (!pas["System.SysUtils"].Eof(tf)) {
            pas["System.SysUtils"].Readln(tf,{get: function () {
                return sLine;
              }, set: function (v) {
                sLine = v;
              }});
            this.memLPDescription1.Lines.Add(sLine);
          };
          pas["System.SysUtils"].CloseFile(tf);
        };
        this.lblLPScore1.SetCaption(pas["System.SysUtils"].FloatToStrF($mod.arrLPScore[iListPosition - 1],pas["System.SysUtils"].TFloatFormat.ffFixed,10,1));
        this.btnLPView1.SetEnabled(true);
        this.memLPDescription1.Lines.SetLine(0,this.memLPDescription1.Lines.GetLine(0));
        this.pnlLPProduct1.Refresh();
        if (pas["System.SysUtils"].FileExists("ProductLogos\\" + $mod.arrLPKey[(iListPosition + 1) - 1] + ".png")) {
          this.imgLPLogo2.FPicture.LoadFromFile("ProductLogos\\" + $mod.arrLPKey[(iListPosition + 1) - 1] + ".png")}
         else this.imgLPLogo2.FPicture.LoadFromFile("ProductLogos\\NoLogo.png");
        this.lblLPName2.SetCaption($mod.arrLPName[(iListPosition + 1) - 1]);
        this.lblLPPrice2.SetCaption(pas["System.SysUtils"].IntToStr($mod.arrLPPrice[(iListPosition + 1) - 1]) + " Points");
        this.lblLPStock2.SetCaption("Stock: " + pas["System.SysUtils"].IntToStr($mod.arrLPStock[(iListPosition + 1) - 1]));
        this.btnLPWishlist2.SetEnabled(true);
        if ($mod.arrLPinWishlist[(iListPosition + 1) - 1] === true) {
          this.btnLPWishlist2.SetCaption("- Wishlist");
          this.btnLPWishlist2.SetHint("Remove product from wishlist");
        } else {
          this.btnLPWishlist2.SetCaption("+ Wishlist");
          this.btnLPWishlist2.SetHint("Add product to wishlist");
        };
        this.memLPDescription2.Lines.Clear();
        if (!pas["System.SysUtils"].FileExists("ProductDescriptions\\" + $mod.arrLPKey[(iListPosition + 1) - 1] + ".txt")) {
          this.memLPDescription2.Lines.Add("No Description");
        } else {
          pas["System.SysUtils"].AssignFile({get: function () {
              return tf;
            }, set: function (v) {
              tf = v;
            }},"ProductDescriptions\\" + $mod.arrLPKey[(iListPosition + 1) - 1] + ".txt");
          pas["System.SysUtils"].Reset(tf);
          while (!pas["System.SysUtils"].Eof(tf)) {
            pas["System.SysUtils"].Readln(tf,{get: function () {
                return sLine;
              }, set: function (v) {
                sLine = v;
              }});
            this.memLPDescription2.Lines.Add(sLine);
          };
          pas["System.SysUtils"].CloseFile(tf);
        };
        this.lblLPScore2.SetCaption(pas["System.SysUtils"].FloatToStrF($mod.arrLPScore[(iListPosition + 1) - 1],pas["System.SysUtils"].TFloatFormat.ffFixed,10,1));
        this.btnLPView2.SetEnabled(true);
        this.memLPDescription2.Lines.SetLine(0,this.memLPDescription2.Lines.GetLine(0));
        this.pnlLPProduct2.Refresh();
        if (pas["System.SysUtils"].FileExists("ProductLogos\\" + $mod.arrLPKey[(iListPosition + 2) - 1] + ".png")) {
          this.imgLPLogo3.FPicture.LoadFromFile("ProductLogos\\" + $mod.arrLPKey[(iListPosition + 2) - 1] + ".png")}
         else this.imgLPLogo3.FPicture.LoadFromFile("ProductLogos\\NoLogo.png");
        this.lblLPName3.SetCaption($mod.arrLPName[(iListPosition + 2) - 1]);
        this.lblLPPrice3.SetCaption(pas["System.SysUtils"].IntToStr($mod.arrLPPrice[(iListPosition + 2) - 1]) + " Points");
        this.lblLPStock3.SetCaption("Stock: " + pas["System.SysUtils"].IntToStr($mod.arrLPStock[(iListPosition + 2) - 1]));
        this.btnLPWishlist3.SetEnabled(true);
        if ($mod.arrLPinWishlist[(iListPosition + 2) - 1] === true) {
          this.btnLPWishlist3.SetCaption("- Wishlist");
          this.btnLPWishlist3.SetHint("Remove product from wishlist");
        } else {
          this.btnLPWishlist3.SetCaption("+ Wishlist");
          this.btnLPWishlist3.SetHint("Add product to wishlist");
        };
        this.memLPDescription3.Lines.Clear();
        if (!pas["System.SysUtils"].FileExists("ProductDescriptions\\" + $mod.arrLPKey[(iListPosition + 2) - 1] + ".txt")) {
          this.memLPDescription3.Lines.Add("No Description");
        } else {
          pas["System.SysUtils"].AssignFile({get: function () {
              return tf;
            }, set: function (v) {
              tf = v;
            }},"ProductDescriptions\\" + $mod.arrLPKey[(iListPosition + 2) - 1] + ".txt");
          pas["System.SysUtils"].Reset(tf);
          while (!pas["System.SysUtils"].Eof(tf)) {
            pas["System.SysUtils"].Readln(tf,{get: function () {
                return sLine;
              }, set: function (v) {
                sLine = v;
              }});
            this.memLPDescription3.Lines.Add(sLine);
          };
          pas["System.SysUtils"].CloseFile(tf);
        };
        this.lblLPScore3.SetCaption(pas["System.SysUtils"].FloatToStrF($mod.arrLPScore[(iListPosition + 2) - 1],pas["System.SysUtils"].TFloatFormat.ffFixed,10,1));
        this.btnLPView3.SetEnabled(true);
        this.memLPDescription3.Lines.SetLine(0,this.memLPDescription3.Lines.GetLine(0));
        this.pnlLPProduct3.Refresh();
        if (pas["System.SysUtils"].FileExists("ProductLogos\\" + $mod.arrLPKey[(iListPosition + 3) - 1] + ".png")) {
          this.imgLPLogo4.FPicture.LoadFromFile("ProductLogos\\" + $mod.arrLPKey[(iListPosition + 3) - 1] + ".png")}
         else this.imgLPLogo4.FPicture.LoadFromFile("ProductLogos\\NoLogo.png");
        this.lblLPName4.SetCaption($mod.arrLPName[(iListPosition + 3) - 1]);
        this.lblLPPrice4.SetCaption(pas["System.SysUtils"].IntToStr($mod.arrLPPrice[(iListPosition + 3) - 1]) + " Points");
        this.lblLPStock4.SetCaption("Stock: " + pas["System.SysUtils"].IntToStr($mod.arrLPStock[(iListPosition + 3) - 1]));
        this.btnLPWishlist4.SetEnabled(true);
        if ($mod.arrLPinWishlist[(iListPosition + 3) - 1] === true) {
          this.btnLPWishlist4.SetCaption("- Wishlist");
          this.btnLPWishlist4.SetHint("Remove product from wishlist");
        } else {
          this.btnLPWishlist4.SetCaption("+ Wishlist");
          this.btnLPWishlist4.SetHint("Add product to wishlist");
        };
        this.memLPDescription4.Lines.Clear();
        if (!pas["System.SysUtils"].FileExists("ProductDescriptions\\" + $mod.arrLPKey[(iListPosition + 3) - 1] + ".txt")) {
          this.memLPDescription4.Lines.Add("No Description");
        } else {
          pas["System.SysUtils"].AssignFile({get: function () {
              return tf;
            }, set: function (v) {
              tf = v;
            }},"ProductDescriptions\\" + $mod.arrLPKey[(iListPosition + 3) - 1] + ".txt");
          pas["System.SysUtils"].Reset(tf);
          while (!pas["System.SysUtils"].Eof(tf)) {
            pas["System.SysUtils"].Readln(tf,{get: function () {
                return sLine;
              }, set: function (v) {
                sLine = v;
              }});
            this.memLPDescription4.Lines.Add(sLine);
          };
          pas["System.SysUtils"].CloseFile(tf);
        };
        this.lblLPScore4.SetCaption(pas["System.SysUtils"].FloatToStrF($mod.arrLPScore[(iListPosition + 3) - 1],pas["System.SysUtils"].TFloatFormat.ffFixed,10,1));
        this.btnLPView4.SetEnabled(true);
        this.memLPDescription4.Lines.SetLine(0,this.memLPDescription4.Lines.GetLine(0));
        this.pnlLPProduct4.Refresh();
      };
      this.memLPDescription1.Lines.SetLine(0,this.memLPDescription1.Lines.GetLine(0));
      if (this.lblLPScore1.GetCaption() === "0") {
        this.lblLPScore1.SetCaption("--");
        this.lblLPScore1.SetHint("No reviews");
      } else this.lblLPScore1.SetHint("Average Review score");
      if (this.lblLPScore2.GetCaption() === "0") {
        this.lblLPScore2.SetCaption("--");
        this.lblLPScore2.SetHint("No reviews");
      } else this.lblLPScore2.SetHint("Average Review score");
      if (this.lblLPScore3.GetCaption() === "0") {
        this.lblLPScore3.SetCaption("--");
        this.lblLPScore3.SetHint("No reviews");
      } else this.lblLPScore3.SetHint("Average Review score");
      if (this.lblLPScore4.GetCaption() === "0") {
        this.lblLPScore4.SetCaption("--");
        this.lblLPScore4.SetHint("No reviews");
      } else this.lblLPScore4.SetHint("Average Review score");
      if ($mod.sCurrentUserType === "A") {
        this.btnLPWishlist1.SetEnabled(false);
        this.btnLPWishlist2.SetEnabled(false);
        this.btnLPWishlist3.SetEnabled(false);
        this.btnLPWishlist4.SetEnabled(false);
      } else {
        this.btnLPWishlist1.SetEnabled(true);
        this.btnLPWishlist2.SetEnabled(true);
        this.btnLPWishlist3.SetEnabled(true);
        this.btnLPWishlist4.SetEnabled(true);
      };
    };
    this.CalculateNextID = function (sIDType) {
      var Result = "";
      var iNextID = 0;
      var iLatestID = 0;
      var sNextID = "";
      var sPrefix = "";
      if (sIDType === "T") {
        this.SwitchToTransactions();
        this.adoMain.SetSort("TransactionID ASC");
        this.adoMain.Last();
        iLatestID = pas["System.SysUtils"].StrToInt(pas.System.Copy(this.adoMain.GetStr("TransactionID"),2,4));
        sPrefix = "T";
      };
      if (sIDType === "P") {
        this.SwitchToProducts();
        this.adoMain.SetSort("ProductID ASC");
        this.adoMain.Last();
        iLatestID = pas["System.SysUtils"].StrToInt(pas.System.Copy(this.adoMain.GetStr("ProductID"),2,4));
        sPrefix = "P";
      };
      if (sIDType === "U") {
        this.SwitchToUsers();
        this.adoMain.SetSort("UserID ASC");
        this.adoMain.Last();
        iLatestID = pas["System.SysUtils"].StrToInt(pas.System.Copy(this.adoMain.GetStr("UserID"),2,4));
        sPrefix = "U";
      };
      iNextID = iLatestID + 1;
      if (iNextID in rtl.createSet(null,1,9)) sNextID = sPrefix + "000" + pas["System.SysUtils"].IntToStr(iNextID);
      if (iNextID in rtl.createSet(null,10,99)) sNextID = sPrefix + "00" + pas["System.SysUtils"].IntToStr(iNextID);
      if ((iNextID >= 100) && (iNextID <= 999)) sNextID = sPrefix + "0" + pas["System.SysUtils"].IntToStr(iNextID);
      if ((iNextID >= 1000) && (iNextID <= 9999)) sNextID = sPrefix + pas["System.SysUtils"].IntToStr(iNextID);
      Result = sNextID;
      return Result;
    };
    this.SwitchToUsers = function () {
      this.adoMain.SetFiltered(false);
      this.adoMain.SetActive(false);
      this.adoMain.SetTable("tblUsers");
      this.adoMain.SetActive(true);
    };
    this.SwitchToTransactions = function () {
      this.adoMain.SetFiltered(false);
      this.adoMain.SetActive(false);
      this.adoMain.SetTable("tblTransactions");
      this.adoMain.SetActive(true);
    };
    this.SwitchToProducts = function () {
      this.adoMain.SetFiltered(false);
      this.adoMain.SetActive(false);
      this.adoMain.SetTable("tblProducts");
      this.adoMain.SetActive(true);
    };
    this.ViewOrders = function (iPosition) {
      if ($mod.iTOrderAmount === 0) {
        this.pnlTOrders1None.SetVisible(true);
        this.pnlTOrders2None.SetVisible(true);
        this.pnlTOrders3None.SetVisible(true);
      };
      if ($mod.iTOrderAmount === 1) {
        this.pnlTOrders1None.SetVisible(false);
        this.pnlTOrders2None.SetVisible(true);
        this.pnlTOrders3None.SetVisible(true);
        this.lblTOrdersName1.SetCaption("Name: " + $mod.arrOProductName[iPosition - 1]);
        this.lblTOrdersSeller1.SetCaption("Seller: " + $mod.arrOSellerName[iPosition - 1]);
        this.lblTOrdersPrice1.SetCaption("Price: " + pas["System.SysUtils"].IntToStr($mod.arrOPrice[iPosition - 1]) + " Points");
        this.lblTOrdersDate1.SetCaption("Date ordered: " + $mod.arrODateOrdered[iPosition - 1]);
        this.lblTOrdersPassword1.SetCaption("Password: " + $mod.arrOPassword[iPosition - 1]);
        if (pas["System.SysUtils"].FileExists("ProductLogos\\" + $mod.arrOProductID[iPosition - 1] + ".png")) {
          this.imgTOrdersLogo1.FPicture.LoadFromFile("ProductLogos\\" + $mod.arrOProductID[iPosition - 1] + ".png")}
         else this.imgTOrdersLogo1.FPicture.LoadFromFile("ProductLogos\\NoLogo.png");
      };
      if ($mod.iTOrderAmount === 2) {
        this.pnlTOrders1None.SetVisible(false);
        this.pnlTOrders2None.SetVisible(false);
        this.pnlTOrders3None.SetVisible(true);
        this.lblTOrdersName1.SetCaption("Name: " + $mod.arrOProductName[iPosition - 1]);
        this.lblTOrdersSeller1.SetCaption("Seller: " + $mod.arrOSellerName[iPosition - 1]);
        this.lblTOrdersPrice1.SetCaption("Price: " + pas["System.SysUtils"].IntToStr($mod.arrOPrice[iPosition - 1]) + " Points");
        this.lblTOrdersDate1.SetCaption("Date ordered: " + $mod.arrODateOrdered[iPosition - 1]);
        this.lblTOrdersPassword1.SetCaption("Password: " + $mod.arrOPassword[iPosition - 1]);
        if (pas["System.SysUtils"].FileExists("ProductLogos\\" + $mod.arrOProductID[iPosition - 1] + ".png")) {
          this.imgTOrdersLogo1.FPicture.LoadFromFile("ProductLogos\\" + $mod.arrOProductID[iPosition - 1] + ".png")}
         else this.imgTOrdersLogo1.FPicture.LoadFromFile("ProductLogos\\NoLogo.png");
        this.lblTOrdersName2.SetCaption("Name: " + $mod.arrOProductName[(iPosition + 1) - 1]);
        this.lblTOrdersSeller2.SetCaption("Seller: " + $mod.arrOSellerName[(iPosition + 1) - 1]);
        this.lblTOrdersPrice2.SetCaption("Price: " + pas["System.SysUtils"].IntToStr($mod.arrOPrice[(iPosition + 1) - 1]) + " Points");
        this.lblTOrdersDate2.SetCaption("Date ordered: " + $mod.arrODateOrdered[(iPosition + 1) - 1]);
        this.lblTOrdersPassword2.SetCaption("Password: " + $mod.arrOPassword[(iPosition + 1) - 1]);
        if (pas["System.SysUtils"].FileExists("ProductLogos\\" + $mod.arrOProductID[(iPosition + 1) - 1] + ".png")) {
          this.imgTOrdersLogo2.FPicture.LoadFromFile("ProductLogos\\" + $mod.arrOProductID[(iPosition + 1) - 1] + ".png")}
         else this.imgTOrdersLogo2.FPicture.LoadFromFile("ProductLogos\\NoLogo.png");
      };
      if ($mod.iTOrderAmount >= 3) {
        this.pnlTOrders1None.SetVisible(false);
        this.pnlTOrders2None.SetVisible(false);
        this.pnlTOrders3None.SetVisible(false);
        this.lblTOrdersName1.SetCaption("Name: " + $mod.arrOProductName[iPosition - 1]);
        this.lblTOrdersSeller1.SetCaption("Seller: " + $mod.arrOSellerName[iPosition - 1]);
        this.lblTOrdersPrice1.SetCaption("Price: " + pas["System.SysUtils"].IntToStr($mod.arrOPrice[iPosition - 1]) + " Points");
        this.lblTOrdersDate1.SetCaption("Date ordered: " + $mod.arrODateOrdered[iPosition - 1]);
        this.lblTOrdersPassword1.SetCaption("Password: " + $mod.arrOPassword[iPosition - 1]);
        if (pas["System.SysUtils"].FileExists("ProductLogos\\" + $mod.arrOProductID[iPosition - 1] + ".png")) {
          this.imgTOrdersLogo1.FPicture.LoadFromFile("ProductLogos\\" + $mod.arrOProductID[iPosition - 1] + ".png")}
         else this.imgTOrdersLogo1.FPicture.LoadFromFile("ProductLogos\\NoLogo.png");
        this.lblTOrdersName2.SetCaption("Name: " + $mod.arrOProductName[(iPosition + 1) - 1]);
        this.lblTOrdersSeller2.SetCaption("Seller: " + $mod.arrOSellerName[(iPosition + 1) - 1]);
        this.lblTOrdersPrice2.SetCaption("Price: " + pas["System.SysUtils"].IntToStr($mod.arrOPrice[(iPosition + 1) - 1]) + " Points");
        this.lblTOrdersDate2.SetCaption("Date ordered: " + $mod.arrODateOrdered[(iPosition + 1) - 1]);
        this.lblTOrdersPassword2.SetCaption("Password: " + $mod.arrOPassword[(iPosition + 1) - 1]);
        if (pas["System.SysUtils"].FileExists("ProductLogos\\" + $mod.arrOProductID[(iPosition + 1) - 1] + ".png")) {
          this.imgTOrdersLogo2.FPicture.LoadFromFile("ProductLogos\\" + $mod.arrOProductID[(iPosition + 1) - 1] + ".png")}
         else this.imgTOrdersLogo2.FPicture.LoadFromFile("ProductLogos\\NoLogo.png");
        this.lblTOrdersName3.SetCaption("Name: " + $mod.arrOProductName[(iPosition + 2) - 1]);
        this.lblTOrdersSeller3.SetCaption("Seller: " + $mod.arrOSellerName[(iPosition + 2) - 1]);
        this.lblTOrdersPrice3.SetCaption("Price: " + pas["System.SysUtils"].IntToStr($mod.arrOPrice[(iPosition + 2) - 1]) + " Points");
        this.lblTOrdersDate3.SetCaption("Date ordered: " + $mod.arrODateOrdered[(iPosition + 2) - 1]);
        this.lblTOrdersPassword3.SetCaption("Password: " + $mod.arrOPassword[(iPosition + 2) - 1]);
        if (pas["System.SysUtils"].FileExists("ProductLogos\\" + $mod.arrOProductID[(iPosition + 2) - 1] + ".png")) {
          this.imgTOrdersLogo3.FPicture.LoadFromFile("ProductLogos\\" + $mod.arrOProductID[(iPosition + 2) - 1] + ".png")}
         else this.imgTOrdersLogo3.FPicture.LoadFromFile("ProductLogos\\NoLogo.png");
      };
    };
    this.ViewDeliveries = function (iPosition) {
      this.edtDeliveriesPassword1.Clear();
      this.edtDeliveriesPassword2.Clear();
      this.edtDeliveriesPassword3.Clear();
      if ($mod.iTDeliveryAmount === 0) {
        this.pnlTDeliveries1None.SetVisible(true);
        this.pnlTDeliveries2None.SetVisible(true);
        this.pnlTDeliveries3None.SetVisible(true);
      };
      if ($mod.iTDeliveryAmount === 1) {
        this.pnlTDeliveries1None.SetVisible(false);
        this.pnlTDeliveries2None.SetVisible(true);
        this.pnlTDeliveries3None.SetVisible(true);
        this.lblTDeliveriesName1.SetCaption("Name: " + $mod.arrDProductName[iPosition - 1]);
        this.lblTDeliveriesBuyer1.SetCaption("Buyer: " + $mod.arrDBuyerName[iPosition - 1]);
        this.lblTDeliveriesPrice1.SetCaption("Price: " + pas["System.SysUtils"].IntToStr($mod.arrDPrice[iPosition - 1]) + " points");
        this.lblTDeliveriesDate1.SetCaption("Date ordered: " + $mod.arrDDateOrdered[iPosition - 1]);
        this.lblTDeliveriesContact1.SetCaption("Contact: " + $mod.arrDContact[iPosition - 1]);
      };
      if ($mod.iTDeliveryAmount === 2) {
        this.pnlTDeliveries1None.SetVisible(false);
        this.pnlTDeliveries2None.SetVisible(false);
        this.pnlTDeliveries3None.SetVisible(true);
        this.lblTDeliveriesName1.SetCaption("Name: " + $mod.arrDProductName[iPosition - 1]);
        this.lblTDeliveriesBuyer1.SetCaption("Buyer: " + $mod.arrDBuyerName[iPosition - 1]);
        this.lblTDeliveriesPrice1.SetCaption("Price: " + pas["System.SysUtils"].IntToStr($mod.arrDPrice[iPosition - 1]) + " points");
        this.lblTDeliveriesDate1.SetCaption("Date ordered: " + $mod.arrDDateOrdered[iPosition - 1]);
        this.lblTDeliveriesContact1.SetCaption("Contact: " + $mod.arrDContact[iPosition - 1]);
        this.lblTDeliveriesName2.SetCaption("Name: " + $mod.arrDProductName[(iPosition + 1) - 1]);
        this.lblTDeliveriesBuyer2.SetCaption("Buyer: " + $mod.arrDBuyerName[(iPosition + 1) - 1]);
        this.lblTDeliveriesPrice2.SetCaption("Price: " + pas["System.SysUtils"].IntToStr($mod.arrDPrice[(iPosition + 1) - 1]) + " points");
        this.lblTDeliveriesDate2.SetCaption("Date ordered: " + $mod.arrDDateOrdered[(iPosition + 1) - 1]);
        this.lblTDeliveriesContact2.SetCaption("Contact: " + $mod.arrDContact[(iPosition + 1) - 1]);
      };
      if ($mod.iTDeliveryAmount >= 3) {
        this.pnlTDeliveries1None.SetVisible(false);
        this.pnlTDeliveries2None.SetVisible(false);
        this.pnlTDeliveries3None.SetVisible(false);
        this.lblTDeliveriesName1.SetCaption("Name: " + $mod.arrDProductName[iPosition - 1]);
        this.lblTDeliveriesBuyer1.SetCaption("Buyer: " + $mod.arrDBuyerName[iPosition - 1]);
        this.lblTDeliveriesPrice1.SetCaption("Price: " + pas["System.SysUtils"].IntToStr($mod.arrDPrice[iPosition - 1]) + " points");
        this.lblTDeliveriesDate1.SetCaption("Date ordered: " + $mod.arrDDateOrdered[iPosition - 1]);
        this.lblTDeliveriesContact1.SetCaption("Contact: " + $mod.arrDContact[iPosition - 1]);
        this.lblTDeliveriesName2.SetCaption("Name: " + $mod.arrDProductName[(iPosition + 1) - 1]);
        this.lblTDeliveriesBuyer2.SetCaption("Buyer: " + $mod.arrDBuyerName[(iPosition + 1) - 1]);
        this.lblTDeliveriesPrice2.SetCaption("Price: " + pas["System.SysUtils"].IntToStr($mod.arrDPrice[(iPosition + 1) - 1]) + " points");
        this.lblTDeliveriesDate2.SetCaption("Date ordered: " + $mod.arrDDateOrdered[(iPosition + 1) - 1]);
        this.lblTDeliveriesContact2.SetCaption("Contact: " + $mod.arrDContact[(iPosition + 1) - 1]);
        this.lblTDeliveriesName3.SetCaption("Name: " + $mod.arrDProductName[(iPosition + 2) - 1]);
        this.lblTDeliveriesBuyer3.SetCaption("Buyer: " + $mod.arrDBuyerName[(iPosition + 2) - 1]);
        this.lblTDeliveriesPrice3.SetCaption("Price: " + pas["System.SysUtils"].IntToStr($mod.arrDPrice[(iPosition + 2) - 1]) + " points");
        this.lblTDeliveriesDate3.SetCaption("Date ordered: " + $mod.arrDDateOrdered[(iPosition + 2) - 1]);
        this.lblTDeliveriesContact3.SetCaption("Contact: " + $mod.arrDContact[(iPosition + 2) - 1]);
      };
    };
    this.viewTransactions = function (iPosition) {
      if ($mod.iTtransactionsAmount === 0) {
        this.pnlTTransactions1None.SetVisible(true);
        this.pnlTTransactions2None.SetVisible(true);
        this.pnlTTransactions3None.SetVisible(true);
      };
      if ($mod.iTtransactionsAmount === 1) {
        this.pnlTTransactions1None.SetVisible(false);
        this.pnlTTransactions2None.SetVisible(true);
        this.pnlTTransactions3None.SetVisible(true);
        this.lblTTransactionName1.SetCaption("Name: " + $mod.arrTProductName[iPosition - 1]);
        this.lblTTransactionSeller1.SetCaption("Seller: " + $mod.arrTSellerName[iPosition - 1]);
        this.lblTTransactionBuyer1.SetCaption("Buyer: " + $mod.arrTBuyerName[iPosition - 1]);
        this.lblTTransactionOrdered1.SetCaption("Date ordered: " + $mod.arrTDateOrdered[iPosition - 1]);
        this.lblTTransactionsDelivered1.SetCaption("Date delivered: " + $mod.arrTDateDelivered[iPosition - 1]);
        this.lblTTransactionPrice1.SetCaption("Price: " + pas["System.SysUtils"].IntToStr($mod.arrTPrice[iPosition - 1]) + " points");
        if ($mod.arrTType[iPosition - 1] === "D") {
          this.lblTTransactionType1.Font.SetColor(32768);
          this.lblTTransactionType1.SetCaption("Delivery");
        };
        if ($mod.arrTType[iPosition - 1] === "O") {
          this.lblTTransactionType1.Font.SetColor(255);
          this.lblTTransactionType1.SetCaption("Order");
        };
      };
      if ($mod.iTtransactionsAmount === 2) {
        this.pnlTTransactions1None.SetVisible(false);
        this.pnlTTransactions2None.SetVisible(false);
        this.pnlTTransactions3None.SetVisible(true);
        this.lblTTransactionName1.SetCaption("Name: " + $mod.arrTProductName[iPosition - 1]);
        this.lblTTransactionSeller1.SetCaption("Seller: " + $mod.arrTSellerName[iPosition - 1]);
        this.lblTTransactionBuyer1.SetCaption("Buyer: " + $mod.arrTBuyerName[iPosition - 1]);
        this.lblTTransactionOrdered1.SetCaption("Date ordered: " + $mod.arrTDateOrdered[iPosition - 1]);
        this.lblTTransactionsDelivered1.SetCaption("Date delivered: " + $mod.arrTDateDelivered[iPosition - 1]);
        this.lblTTransactionPrice1.SetCaption("Price: " + pas["System.SysUtils"].IntToStr($mod.arrTPrice[iPosition - 1]) + " points");
        if ($mod.arrTType[iPosition - 1] === "D") {
          this.lblTTransactionType1.Font.SetColor(32768);
          this.lblTTransactionType1.SetCaption("Delivery");
        };
        if ($mod.arrTType[iPosition - 1] === "O") {
          this.lblTTransactionType1.Font.SetColor(255);
          this.lblTTransactionType1.SetCaption("Order");
        };
        this.lblTTransactionName2.SetCaption("Name: " + $mod.arrTProductName[(iPosition + 1) - 1]);
        this.lblTTransactionSeller2.SetCaption("Seller: " + $mod.arrTSellerName[(iPosition + 1) - 1]);
        this.lblTTransactionBuyer2.SetCaption("Buyer: " + $mod.arrTBuyerName[(iPosition + 1) - 1]);
        this.lblTTransactionOrdered2.SetCaption("Date ordered: " + $mod.arrTDateOrdered[(iPosition + 1) - 1]);
        this.lblTTransactionsDelivered2.SetCaption("Date delivered: " + $mod.arrTDateDelivered[(iPosition + 1) - 1]);
        this.lblTTransactionPrice2.SetCaption("Price: " + pas["System.SysUtils"].IntToStr($mod.arrTPrice[(iPosition + 1) - 1]) + " points");
        if ($mod.arrTType[(iPosition + 1) - 1] === "D") {
          this.lblTTransactionType2.Font.SetColor(32768);
          this.lblTTransactionType2.SetCaption("Delivery");
        };
        if ($mod.arrTType[(iPosition + 1) - 1] === "O") {
          this.lblTTransactionType2.Font.SetColor(255);
          this.lblTTransactionType2.SetCaption("Order");
        };
      };
      if ($mod.iTtransactionsAmount >= 3) {
        this.pnlTTransactions1None.SetVisible(false);
        this.pnlTTransactions2None.SetVisible(false);
        this.pnlTTransactions3None.SetVisible(false);
        this.lblTTransactionName1.SetCaption("Name: " + $mod.arrTProductName[iPosition - 1]);
        this.lblTTransactionSeller1.SetCaption("Seller: " + $mod.arrTSellerName[iPosition - 1]);
        this.lblTTransactionBuyer1.SetCaption("Buyer: " + $mod.arrTBuyerName[iPosition - 1]);
        this.lblTTransactionOrdered1.SetCaption("Date ordered: " + $mod.arrTDateOrdered[iPosition - 1]);
        this.lblTTransactionsDelivered1.SetCaption("Date delivered: " + $mod.arrTDateDelivered[iPosition - 1]);
        this.lblTTransactionPrice1.SetCaption("Price: " + pas["System.SysUtils"].IntToStr($mod.arrTPrice[iPosition - 1]) + " points");
        if ($mod.arrTType[iPosition - 1] === "D") {
          this.lblTTransactionType1.Font.SetColor(32768);
          this.lblTTransactionType1.SetCaption("Delivery");
        };
        if ($mod.arrTType[iPosition - 1] === "O") {
          this.lblTTransactionType1.Font.SetColor(255);
          this.lblTTransactionType1.SetCaption("Order");
        };
        this.lblTTransactionName2.SetCaption("Name: " + $mod.arrTProductName[(iPosition + 1) - 1]);
        this.lblTTransactionSeller2.SetCaption("Seller: " + $mod.arrTSellerName[(iPosition + 1) - 1]);
        this.lblTTransactionBuyer2.SetCaption("Buyer: " + $mod.arrTBuyerName[(iPosition + 1) - 1]);
        this.lblTTransactionOrdered2.SetCaption("Date ordered: " + $mod.arrTDateOrdered[(iPosition + 1) - 1]);
        this.lblTTransactionsDelivered2.SetCaption("Date delivered: " + $mod.arrTDateDelivered[(iPosition + 1) - 1]);
        this.lblTTransactionPrice2.SetCaption("Price: " + pas["System.SysUtils"].IntToStr($mod.arrTPrice[(iPosition + 1) - 1]) + " points");
        if ($mod.arrTType[(iPosition + 1) - 1] === "D") {
          this.lblTTransactionType2.Font.SetColor(32768);
          this.lblTTransactionType2.SetCaption("Delivery");
        };
        if ($mod.arrTType[(iPosition + 1) - 1] === "O") {
          this.lblTTransactionType2.Font.SetColor(255);
          this.lblTTransactionType2.SetCaption("Order");
        };
        this.lblTTransactionName3.SetCaption("Name: " + $mod.arrTProductName[(iPosition + 2) - 1]);
        this.lblTTransactionSeller3.SetCaption("Seller: " + $mod.arrTSellerName[(iPosition + 2) - 1]);
        this.lblTTransactionBuyer3.SetCaption("Buyer: " + $mod.arrTBuyerName[(iPosition + 2) - 1]);
        this.lblTTransactionOrdered3.SetCaption("Date ordered: " + $mod.arrTDateOrdered[(iPosition + 2) - 1]);
        this.lblTTransactionsDelivered3.SetCaption("Date delivered: " + $mod.arrTDateDelivered[(iPosition + 2) - 1]);
        this.lblTTransactionPrice3.SetCaption("Price: " + pas["System.SysUtils"].IntToStr($mod.arrTPrice[(iPosition + 2) - 1]) + " points");
        if ($mod.arrTType[(iPosition + 2) - 1] === "D") {
          this.lblTTransactionType3.Font.SetColor(32768);
          this.lblTTransactionType3.SetCaption("Delivery");
        };
        if ($mod.arrTType[(iPosition + 2) - 1] === "O") {
          this.lblTTransactionType3.Font.SetColor(255);
          this.lblTTransactionType3.SetCaption("Order");
        };
      };
    };
    this.StoreAllTransactions = function () {
      var arrBuyerID = rtl.arraySetLength(null,"",1000);
      var arrSellerID = rtl.arraySetLength(null,"",1000);
      var arrProductID = rtl.arraySetLength(null,"",1000);
      var i = 0;
      var bflag = false;
      var bflag1 = false;
      var bflag2 = false;
      this.SwitchToTransactions();
      this.adoMain.SetFiltered(false);
      this.adoMain.SetFilter("BuyerID = " + pas["System.SysUtils"].QuotedStr($mod.sCurrentUserKey));
      this.adoMain.SetFiltered(true);
      this.adoMain.SetSort("TransactionID  ASC");
      this.adoMain.First();
      i = 1;
      while (!this.adoMain.GetEof()) {
        if (this.adoMain.GetStr("TransactionStatus") === "Pending") {
          arrSellerID[i - 1] = this.adoMain.GetStr("SellerID");
          arrProductID[i - 1] = this.adoMain.GetStr("ProductID");
          $mod.arrOTransactionID[i - 1] = this.adoMain.GetStr("TransactionID");
          $mod.arrODateOrdered[i - 1] = this.adoMain.GetStr("DateOfOrder");
          $mod.arrOPassword[i - 1] = this.adoMain.GetStr("TransactionPassword");
          i += 1;
        };
        this.adoMain.Next();
      };
      $mod.iTOrderAmount = i - 1;
      this.SwitchToUsers();
      for (var $l = 1, $end = $mod.iTOrderAmount; $l <= $end; $l++) {
        i = $l;
        this.adoMain.SetFiltered(false);
        this.adoMain.SetFilter("UserID = " + pas["System.SysUtils"].QuotedStr(arrSellerID[i - 1]));
        this.adoMain.SetFiltered(true);
        this.adoMain.First();
        $mod.arrOSellerName[i - 1] = this.adoMain.GetStr("Username");
      };
      this.SwitchToProducts();
      for (var $l1 = 1, $end1 = $mod.iTOrderAmount; $l1 <= $end1; $l1++) {
        i = $l1;
        bflag = false;
        this.adoMain.First();
        while (!this.adoMain.GetEof() && (bflag === false)) {
          if (this.adoMain.GetStr("ProductID") === arrProductID[i - 1]) {
            bflag = true;
            $mod.arrOProductID[i - 1] = arrProductID[i - 1];
            $mod.arrOProductName[i - 1] = this.adoMain.GetStr("ItemName");
            $mod.arrOPrice[i - 1] = this.adoMain.GetInt("Price");
          } else this.adoMain.Next();
        };
      };
      this.SwitchToTransactions();
      this.adoMain.SetFiltered(false);
      this.adoMain.SetFilter("SellerID = " + pas["System.SysUtils"].QuotedStr($mod.sCurrentUserKey));
      this.adoMain.SetFiltered(true);
      this.adoMain.SetSort("TransactionID  ASC");
      this.adoMain.First();
      i = 1;
      while (!this.adoMain.GetEof()) {
        if (this.adoMain.GetStr("TransactionStatus") === "Pending") {
          arrBuyerID[i - 1] = this.adoMain.GetStr("BuyerID");
          arrProductID[i - 1] = this.adoMain.GetStr("ProductID");
          $mod.arrDTransactionID[i - 1] = this.adoMain.GetStr("TransactionID");
          $mod.arrDproductID[i - 1] = this.adoMain.GetStr("ProductID");
          $mod.arrDDateOrdered[i - 1] = this.adoMain.GetStr("DateOfOrder");
          $mod.arrDPassword[i - 1] = this.adoMain.GetStr("TransactionPassword");
          i += 1;
        };
        this.adoMain.Next();
      };
      $mod.iTDeliveryAmount = i - 1;
      this.SwitchToUsers();
      for (var $l2 = 1, $end2 = $mod.iTDeliveryAmount; $l2 <= $end2; $l2++) {
        i = $l2;
        bflag = false;
        this.adoMain.First();
        while (!this.adoMain.GetEof() && (bflag === false)) {
          if (arrBuyerID[i - 1] === this.adoMain.GetStr("UserID")) {
            $mod.arrDBuyerName[i - 1] = this.adoMain.GetStr("Username");
            $mod.arrDContact[i - 1] = this.adoMain.GetStr("PhoneNumber");
            bflag = true;
          } else this.adoMain.Next();
        };
      };
      this.SwitchToProducts();
      for (var $l3 = 1, $end3 = $mod.iTDeliveryAmount; $l3 <= $end3; $l3++) {
        i = $l3;
        bflag = false;
        this.adoMain.First();
        while (!this.adoMain.GetEof() && (bflag === false)) {
          if (arrProductID[i - 1] === this.adoMain.GetStr("ProductID")) {
            $mod.arrDProductName[i - 1] = this.adoMain.GetStr("itemname");
            $mod.arrDPrice[i - 1] = this.adoMain.GetInt("Price");
            bflag = true;
          } else this.adoMain.Next();
        };
      };
      this.SwitchToTransactions();
      this.adoMain.SetFilter("Transactionstatus = " + pas["System.SysUtils"].QuotedStr("Successful"));
      this.adoMain.SetFiltered(true);
      this.adoMain.SetSort("DateOfPickup  DESC");
      this.adoMain.First();
      i = 1;
      while (!this.adoMain.GetEof()) {
        if ((this.adoMain.GetStr("BuyerID") === $mod.sCurrentUserKey) || (this.adoMain.GetStr("SellerID") === $mod.sCurrentUserKey)) {
          arrBuyerID[i - 1] = this.adoMain.GetStr("BuyerID");
          arrSellerID[i - 1] = this.adoMain.GetStr("SellerID");
          arrProductID[i - 1] = this.adoMain.GetStr("ProductID");
          $mod.arrTDateOrdered[i - 1] = this.adoMain.GetStr("DateOfOrder");
          $mod.arrTDateDelivered[i - 1] = this.adoMain.GetStr("DateOfPickup");
          if (this.adoMain.GetStr("SellerID") === $mod.sCurrentUserKey) {
            $mod.arrTType[i - 1] = "D";
          } else $mod.arrTType[i - 1] = "O";
          i += 1;
        };
        this.adoMain.Next();
      };
      $mod.iTtransactionsAmount = i - 1;
      this.SwitchToUsers();
      for (var $l4 = 1, $end4 = $mod.iTtransactionsAmount; $l4 <= $end4; $l4++) {
        i = $l4;
        bflag1 = false;
        bflag2 = false;
        this.adoMain.First();
        while ((!this.adoMain.GetEof() && (bflag1 === false)) || (bflag2 === false)) {
          if (arrBuyerID[i - 1] === this.adoMain.GetStr("UserID")) {
            $mod.arrTBuyerName[i - 1] = this.adoMain.GetStr("Username");
            bflag1 = true;
          };
          if (arrSellerID[i - 1] === this.adoMain.GetStr("UserID")) {
            $mod.arrTSellerName[i - 1] = this.adoMain.GetStr("Username");
            bflag2 = true;
          };
          this.adoMain.Next();
        };
      };
      this.SwitchToProducts();
      for (var $l5 = 1, $end5 = $mod.iTtransactionsAmount; $l5 <= $end5; $l5++) {
        i = $l5;
        bflag = false;
        this.adoMain.First();
        while (!this.adoMain.GetEof() && (bflag === false)) {
          if (arrProductID[i - 1] === this.adoMain.GetStr("ProductID")) {
            $mod.arrTProductName[i - 1] = this.adoMain.GetStr("itemname");
            $mod.arrTPrice[i - 1] = this.adoMain.GetInt("Price");
            bflag = true;
          } else this.adoMain.Next();
        };
      };
    };
    this.AddToWishlist = async function (sUserID, sProductID) {
      var tf = null;
      var ipos = 0;
      var slyn = "";
      var sTfUserID = "";
      var sTFProductID = "";
      if (pas["System.SysUtils"].FileExists("Wishlists.txt")) {
        pas["System.SysUtils"].AssignFile({get: function () {
            return tf;
          }, set: function (v) {
            tf = v;
          }},"Wishlists.txt");
        pas["System.SysUtils"].Reset(tf);
        while (!pas["System.SysUtils"].Eof(tf)) {
          pas["System.SysUtils"].Readln(tf,{get: function () {
              return slyn;
            }, set: function (v) {
              slyn = v;
            }});
          ipos = pas.System.Pos("*",slyn);
          sTfUserID = pas.System.Copy(slyn,1,ipos - 1);
          if (sTfUserID === sUserID) {
            pas.System.Delete({get: function () {
                return slyn;
              }, set: function (v) {
                slyn = v;
              }},1,ipos);
            sTFProductID = slyn;
            if (sTFProductID === sProductID) {
              (await pas["Vcl.Dialogs"].ShowMessage("You have already added this product to your wishlist"));
              pas["System.SysUtils"].CloseFile(tf);
              return;
            };
          };
        };
        pas["System.SysUtils"].Append(tf);
        pas["System.SysUtils"].Writeln(tf,$mod.sCurrentUserKey + "*" + sProductID);
        pas["System.SysUtils"].CloseFile(tf);
        (await pas["Vcl.Dialogs"].ShowMessage("Successfully added product to wishlist"));
      } else (await pas["Vcl.Dialogs"].ShowMessage("This feature isn't working at the moment"));
    };
    this.RemoveFromWishlist = async function (sUserID, sProductID) {
      var tf1 = null;
      var tf2 = null;
      var i = 0;
      var sLine = "";
      var sline1 = "";
      var sTFProductID = "";
      var sTfUserID = "";
      var ipos = 0;
      var iCount = 0;
      var arrNewTextfile = rtl.arraySetLength(null,"",1000);
      var bAdd = false;
      if (!pas["System.SysUtils"].FileExists("Wishlists.txt")) {
        (await pas["Vcl.Dialogs"].ShowMessage("Something went wrong"));
        return;
      };
      pas["System.SysUtils"].AssignFile({get: function () {
          return tf1;
        }, set: function (v) {
          tf1 = v;
        }},"Wishlists.txt");
      pas["System.SysUtils"].Reset(tf1);
      i = 1;
      while (!pas["System.SysUtils"].Eof(tf1)) {
        bAdd = true;
        pas["System.SysUtils"].Readln(tf1,{get: function () {
            return sLine;
          }, set: function (v) {
            sLine = v;
          }});
        sline1 = sLine;
        ipos = pas.System.Pos("*",sLine);
        sTfUserID = pas.System.Copy(sLine,1,ipos - 1);
        if (sTfUserID === $mod.sCurrentUserKey) {
          pas.System.Delete({get: function () {
              return sLine;
            }, set: function (v) {
              sLine = v;
            }},1,ipos);
          sTFProductID = sLine;
          if (sTFProductID === sProductID) {
            bAdd = false;
          };
        };
        if (bAdd === true) {
          arrNewTextfile[i - 1] = sline1;
          i += 1;
        };
      };
      iCount = i - 1;
      pas["System.SysUtils"].CloseFile(tf1);
      pas["System.SysUtils"].AssignFile({get: function () {
          return tf2;
        }, set: function (v) {
          tf2 = v;
        }},"Wishlists.txt");
      pas["System.SysUtils"].Rewrite(tf2);
      pas["System.SysUtils"].Append(tf2);
      for (var $l = 1, $end = iCount; $l <= $end; $l++) {
        i = $l;
        pas["System.SysUtils"].Writeln(tf2,arrNewTextfile[i - 1]);
      };
      pas["System.SysUtils"].CloseFile(tf2);
      (await pas["Vcl.Dialogs"].ShowMessage("Product has been successfully removed from your wishlist"));
    };
    this.LoadEditProductPage = function (sProductID) {
      var bflag = false;
      var sProductName = "";
      var iStock = 0;
      var iPrice = 0;
      var iDeliveryTime = 0;
      var iSold = 0;
      this.SwitchToProducts();
      this.adoMain.First();
      bflag = false;
      while (!this.adoMain.GetEof() && (bflag === false)) {
        if (this.adoMain.GetStr("ProductID") === sProductID) {
          bflag = true;
          sProductName = this.adoMain.GetStr("ItemName");
          iStock = this.adoMain.GetInt("Stock");
          iPrice = this.adoMain.GetInt("Price");
          iDeliveryTime = this.adoMain.GetInt("DeliveryTime");
          iSold = this.adoMain.GetInt("Sold");
        } else this.adoMain.Next();
      };
      this.lblEPProductName.SetCaption(sProductName);
      this.sedEPStock.SetV(iStock);
      this.sedEPPrice.SetV(iPrice);
      this.sedEPDeliveryTime.SetV(iDeliveryTime);
      this.lblEPAmountSold.SetCaption("Amount Sold: " + pas["System.SysUtils"].IntToStr(iSold));
      if (pas["System.SysUtils"].FileExists("ProductLogos\\" + sProductID + ".png")) {
        this.imgEPLogo.FPicture.LoadFromFile("ProductLogos\\" + sProductID + ".png")}
       else this.imgEPLogo.FPicture.LoadFromFile("ProductLogos\\NoLogo.png");
      if (this.HasPendingDeliveries(sProductID) === true) {
        this.btnEPUpdateName.SetEnabled(false);
        this.btnEPEditlogo.SetEnabled(false);
        this.btnEPUpdatestock.SetEnabled(false);
        this.btnEPUpdatePrice.SetEnabled(false);
        this.btnEPUpdateTime.SetEnabled(false);
        this.lblEPCantEdit.SetVisible(true);
        this.btnEPDelete.SetEnabled(false);
        this.sedEPPrice.SetEnabled(false);
        this.sedEPStock.SetEnabled(false);
        this.sedEPDeliveryTime.SetEnabled(false);
        this.edtEPProductName.SetEnabled(false);
        this.btnEPChooseLogo.SetEnabled(false);
        this.btnEPResetLogo.SetEnabled(false);
      } else {
        this.btnEPUpdateName.SetEnabled(true);
        this.btnEPEditlogo.SetEnabled(true);
        this.btnEPUpdatestock.SetEnabled(true);
        this.btnEPUpdatePrice.SetEnabled(true);
        this.btnEPUpdateTime.SetEnabled(true);
        this.lblEPCantEdit.SetVisible(false);
        this.btnEPDelete.SetEnabled(true);
        this.sedEPPrice.SetEnabled(true);
        this.sedEPStock.SetEnabled(true);
        this.sedEPDeliveryTime.SetEnabled(true);
        this.edtEPProductName.SetEnabled(true);
        this.btnEPChooseLogo.SetEnabled(true);
        this.btnEPResetLogo.SetEnabled(true);
      };
    };
    this.HasPendingDeliveries = function (sProductID) {
      var Result = false;
      var bflag = false;
      this.SwitchToTransactions();
      this.adoMain.First();
      bflag = false;
      while (!this.adoMain.GetEof() && (bflag === false)) {
        if ((this.adoMain.GetStr("ProductID") === sProductID) && (this.adoMain.GetStr("TransactionStatus") === "Pending")) {
          bflag = true;
        } else this.adoMain.Next();
      };
      Result = bflag;
      return Result;
    };
  });
  this.frmMain = null;
  this.sCurrentUserKey = "";
  this.sCurrentUserName = "";
  this.sCurrentUserType = "";
  this.sCurrentProductID = "";
  this.iRecentPosition = 0;
  this.iAdminreviewedPosition = 0;
  this.iDeliveriesPosition = 0;
  this.iRecentAmount = 0;
  this.iAdminReviewedAmount = 0;
  this.iDeliveriesAmount = 0;
  this.TextEncryption = null;
  this.iListPosition = 0;
  this.arrLPKey = rtl.arraySetLength(null,"",1000);
  this.arrLPPrice = rtl.arraySetLength(null,0,1000);
  this.arrLPName = rtl.arraySetLength(null,"",1000);
  this.arrLPScore = rtl.arraySetLength(null,0.0,1000);
  this.arrLPStock = rtl.arraySetLength(null,0,1000);
  this.arrLPinWishlist = rtl.arraySetLength(null,false,1000);
  this.iAmountToList = 0;
  this.arrTBuyerName = rtl.arraySetLength(null,"",1000);
  this.arrTSellerName = rtl.arraySetLength(null,"",1000);
  this.arrTProductName = rtl.arraySetLength(null,"",1000);
  this.arrTDateOrdered = rtl.arraySetLength(null,"",1000);
  this.arrTDateDelivered = rtl.arraySetLength(null,"",1000);
  this.arrTPrice = rtl.arraySetLength(null,0,1000);
  this.arrTType = rtl.arraySetLength(null,"",1000);
  this.iTTransactionPosition = 0;
  this.iTtransactionsAmount = 0;
  this.arrOTransactionID = rtl.arraySetLength(null,"",1000);
  this.arrOProductName = rtl.arraySetLength(null,"",1000);
  this.arrOSellerName = rtl.arraySetLength(null,"",1000);
  this.arrOPrice = rtl.arraySetLength(null,0,1000);
  this.arrODateOrdered = rtl.arraySetLength(null,"",1000);
  this.arrOPassword = rtl.arraySetLength(null,"",1000);
  this.arrOProductID = rtl.arraySetLength(null,"",1000);
  this.iTOrderposition = 0;
  this.iTOrderAmount = 0;
  this.arrDTransactionID = rtl.arraySetLength(null,"",1000);
  this.arrDproductID = rtl.arraySetLength(null,"",1000);
  this.arrDProductName = rtl.arraySetLength(null,"",1000);
  this.arrDBuyerName = rtl.arraySetLength(null,"",1000);
  this.arrDContact = rtl.arraySetLength(null,"",1000);
  this.arrDPrice = rtl.arraySetLength(null,0,1000);
  this.arrDDateOrdered = rtl.arraySetLength(null,"",1000);
  this.arrDPassword = rtl.arraySetLength(null,"",1000);
  this.iTDeliveryposition = 0;
  this.iTDeliveryAmount = 0;
  this.arrDRecentPID = rtl.arraySetLength(null,"",10000);
  this.arrDRecentinWishlist = rtl.arraySetLength(null,false,1000);
  this.arrDRecentPPrice = rtl.arraySetLength(null,0,10000);
  this.arrDRecentPName = rtl.arraySetLength(null,"",10000);
  this.arrDAdminReviewedinWishlist = rtl.arraySetLength(null,false,1000);
  this.arrDAdminReviewedPID = rtl.arraySetLength(null,"",10000);
  this.arrDAdminReviewedPPrice = rtl.arraySetLength(null,0,10000);
  this.arrDAdminReviewedPName = rtl.arraySetLength(null,"",10000);
  this.arrDDeliveryinWishlist = rtl.arraySetLength(null,false,1000);
  this.arrDDeliveryPID = rtl.arraySetLength(null,"",10000);
  this.arrDDeliveryPPrice = rtl.arraySetLength(null,0,10000);
  this.arrDDeliveryPName = rtl.arraySetLength(null,"",10000);
  this.bInDescription = false;
  this.tsPreviousPage = null;
});
rtl.module("program",["System","System.Classes","System.SysUtils","Vcl.Graphics","Vcl.Controls","Vcl.Forms","Vcl.Dialogs","Vcl.ExtCtrls","Vcl.StdCtrls","Vcl.Buttons","Vcl.ComCtrls","Vcl.ExtDlgs","Vcl.Samples.Spin","Vcl.DBGrids","Data.DB","Data.Win.ADODB","PAT_u","ReviewProducts_u","Reviews_u","EcoScoreCalculator_u"],function () {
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
    pas.PAT_u.frmMain.FName = "frmMain";
    $mod.Init(pas.PAT_u.frmMain.H,'{"w": 796, "h": 553, "text": "frmMain", "color": 12499240, "fontPx": 16, "fontName": "Roboto"}');
    pas.PAT_u.frmMain.OnActivate = rtl.createCallback(pas.PAT_u.frmMain,"FormActivate");
    pas.PAT_u.frmMain.pcMain = pas["Vcl.ComCtrls"].TPageControl.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.pcMain.FName = "pcMain";
    $mod.Place(pas.PAT_u.frmMain.pcMain.H,pas.PAT_u.frmMain.H,'{"x": 0, "y": -26, "w": 913, "h": 590}');
    pas.PAT_u.frmMain.pcMain.OnChange = rtl.createCallback(pas.PAT_u.frmMain,"pcMainChange");
    pas.PAT_u.frmMain.tsStartUp = pas["Vcl.ComCtrls"].TTabSheet.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.tsStartUp.FName = "tsStartUp";
    $mod.Place(pas.PAT_u.frmMain.tsStartUp.H,pas.PAT_u.frmMain.pcMain.H,'{"x": 4, "y": 24, "w": 905, "h": 562}');
    pas.PAT_u.frmMain.imgBG1 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.imgBG1.FName = "imgBG1";
    $mod.Place(pas.PAT_u.frmMain.imgBG1.H,pas.PAT_u.frmMain.tsStartUp.H,'{"x": 0, "y": 0, "w": 833, "h": 553, "pic": "dfm_frmmain_imgbg1", "stretch": true, "proportional": true}');
    pas.PAT_u.frmMain.lblFSCaption1 = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.lblFSCaption1.FName = "lblFSCaption1";
    $mod.Place(pas.PAT_u.frmMain.lblFSCaption1.H,pas.PAT_u.frmMain.tsStartUp.H,'{"x": 208, "y": 0, "w": 377, "h": 99, "visible": false, "wrap": true, "autosize": false, "text": "Welcome to The Eco-Friendly Exchange shop", "fontPx": 27, "fontName": "Roboto", "fontColor": 16777215,' + ' "bold": true, "underline": false, "center": true, "layout": "tlCenter"}');
    pas.PAT_u.frmMain.lblFSCaption2 = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.lblFSCaption2.FName = "lblFSCaption2";
    $mod.Place(pas.PAT_u.frmMain.lblFSCaption2.H,pas.PAT_u.frmMain.tsStartUp.H,'{"x": 0, "y": 144, "w": 799, "h": 73, "autosize": false, "text": "Let\\u0027s save Earth!", "fontPx": 48, "fontName": "Roboto", "fontColor": 65280, "bold": true, "underline": false, "center": true}');
    pas.PAT_u.frmMain.lblFSCaption3 = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.lblFSCaption3.FName = "lblFSCaption3";
    $mod.Place(pas.PAT_u.frmMain.lblFSCaption3.H,pas.PAT_u.frmMain.tsStartUp.H,'{"x": 257, "y": 201, "w": 289, "h": 23, "text": "One eco-friendly product at a time", "fontPx": 19, "fontName": "Tahoma", "fontColor": 32768, "bold": false, "underline": false}');
    pas.PAT_u.frmMain.imgFSSignUp = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.imgFSSignUp.FName = "imgFSSignUp";
    $mod.Place(pas.PAT_u.frmMain.imgFSSignUp.H,pas.PAT_u.frmMain.tsStartUp.H,'{"x": 311, "y": 320, "w": 186, "h": 49, "pic": "dfm_frmmain_imgfssignup", "stretch": true, "proportional": true}');
    pas.PAT_u.frmMain.imgFSLogin = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.imgFSLogin.FName = "imgFSLogin";
    $mod.Place(pas.PAT_u.frmMain.imgFSLogin.H,pas.PAT_u.frmMain.tsStartUp.H,'{"x": 311, "y": 259, "w": 186, "h": 49, "pic": "dfm_frmmain_imgfslogin", "stretch": true, "proportional": true}');
    pas.PAT_u.frmMain.lblFSLogin = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.lblFSLogin.FName = "lblFSLogin";
    $mod.Place(pas.PAT_u.frmMain.lblFSLogin.H,pas.PAT_u.frmMain.tsStartUp.H,'{"x": 311, "y": 259, "w": 186, "h": 49, "hint": "Go to login page (If you already have an account)", "autosize": false, "text": "Log in       ", "fontPx": 24, "fontName": "Roboto", "fontColor": 65280,' + ' "bold": true, "underline": false, "center": true, "layout": "tlCenter"}');
    pas.PAT_u.frmMain.lblFSLogin.OnClick = rtl.createCallback(pas.PAT_u.frmMain,"lblFSLoginClick");
    pas.PAT_u.frmMain.lblFSSignUp = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.lblFSSignUp.FName = "lblFSSignUp";
    $mod.Place(pas.PAT_u.frmMain.lblFSSignUp.H,pas.PAT_u.frmMain.tsStartUp.H,'{"x": 311, "y": 320, "w": 186, "h": 49, "hint": "Go to sign up page (Create new account)", "autosize": false, "text": "Sign Up        ", "fontPx": 24, "fontName": "Roboto", "fontColor": 65280, "bold":' + ' true, "underline": false, "center": true, "layout": "tlCenter"}');
    pas.PAT_u.frmMain.lblFSSignUp.OnClick = rtl.createCallback(pas.PAT_u.frmMain,"lblFSSignUpClick");
    pas.PAT_u.frmMain.tsLogin = pas["Vcl.ComCtrls"].TTabSheet.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.tsLogin.FName = "tsLogin";
    $mod.Place(pas.PAT_u.frmMain.tsLogin.H,pas.PAT_u.frmMain.pcMain.H,'{"x": 4, "y": 24, "w": 905, "h": 562}');
    pas.PAT_u.frmMain.tsLogin.OnExit = rtl.createCallback(pas.PAT_u.frmMain,"tsLoginExit");
    pas.PAT_u.frmMain.imgBG2 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.imgBG2.FName = "imgBG2";
    $mod.Place(pas.PAT_u.frmMain.imgBG2.H,pas.PAT_u.frmMain.tsLogin.H,'{"x": 0, "y": 0, "w": 905, "h": 562, "pic": "dfm_frmmain_imgbg2", "stretch": true}');
    pas.PAT_u.frmMain.lblLICaption = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.lblLICaption.FName = "lblLICaption";
    $mod.Place(pas.PAT_u.frmMain.lblLICaption.H,pas.PAT_u.frmMain.tsLogin.H,'{"x": 0, "y": 80, "w": 808, "h": 72, "autosize": false, "text": "LOGIN", "fontPx": 60, "fontName": "Roboto", "fontColor": 3316233, "bold": true, "underline": false, "center": true}');
    pas.PAT_u.frmMain.imgLILogin = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.imgLILogin.FName = "imgLILogin";
    $mod.Place(pas.PAT_u.frmMain.imgLILogin.H,pas.PAT_u.frmMain.tsLogin.H,'{"x": 320, "y": 331, "w": 186, "h": 49, "pic": "dfm_frmmain_imglilogin", "stretch": true, "proportional": true}');
    pas.PAT_u.frmMain.lblLILogin = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.lblLILogin.FName = "lblLILogin";
    $mod.Place(pas.PAT_u.frmMain.lblLILogin.H,pas.PAT_u.frmMain.tsLogin.H,'{"x": 320, "y": 331, "w": 186, "h": 49, "hint": "Log into account", "autosize": false, "text": "Login", "fontPx": 24, "fontName": "Roboto", "fontColor": 65280, "bold": true, "underline": false, "cente' + 'r": true, "layout": "tlCenter"}');
    pas.PAT_u.frmMain.lblLILogin.OnClick = rtl.createCallback(pas.PAT_u.frmMain,"lblLILoginClick");
    pas.PAT_u.frmMain.lblLINoAccount1 = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.lblLINoAccount1.FName = "lblLINoAccount1";
    $mod.Place(pas.PAT_u.frmMain.lblLINoAccount1.H,pas.PAT_u.frmMain.tsLogin.H,'{"x": 330, "y": 296, "w": 89, "h": 19, "text": "No account?"}');
    pas.PAT_u.frmMain.lblLINoAccount2 = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.lblLINoAccount2.FName = "lblLINoAccount2";
    $mod.Place(pas.PAT_u.frmMain.lblLINoAccount2.H,pas.PAT_u.frmMain.tsLogin.H,'{"x": 425, "y": 296, "w": 56, "h": 19, "hint": "Go to signup page", "text": "Sign Up", "fontPx": 16, "fontName": "Roboto", "fontColor": 16711680, "bold": false, "underline": true, "cursor": 1}');
    pas.PAT_u.frmMain.lblLINoAccount2.OnClick = rtl.createCallback(pas.PAT_u.frmMain,"lblLINoAccount2Click");
    pas.PAT_u.frmMain.imgBack4 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.imgBack4.FName = "imgBack4";
    $mod.Place(pas.PAT_u.frmMain.imgBack4.H,pas.PAT_u.frmMain.tsLogin.H,'{"x": 3, "y": 3, "w": 110, "h": 36, "pic": "dfm_frmmain_imgback4", "stretch": true, "proportional": true, "hint": "Go back to startup page"}');
    pas.PAT_u.frmMain.imgBack4.OnClick = rtl.createCallback(pas.PAT_u.frmMain,"imgBack4Click");
    pas.PAT_u.frmMain.edtLIUsername = pas["Vcl.StdCtrls"].TEdit.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.edtLIUsername.FName = "edtLIUsername";
    $mod.Place(pas.PAT_u.frmMain.edtLIUsername.H,pas.PAT_u.frmMain.tsLogin.H,'{"x": 264, "y": 200, "w": 282, "h": 33, "maxLength": 30, "textHint": "Username", "hint": "Enter your username (Max 30 characters)", "showHint": true, "color": 16777215, "fontPx": 21, "fontName": "Robo' + 'to", "fontColor": 0, "bold": true, "underline": false, "center": true}');
    pas.PAT_u.frmMain.edtLIUsername.OnChange = rtl.createCallback(pas.PAT_u.frmMain,"edtLIUsernameChange");
    pas.PAT_u.frmMain.edtLIUsername.OnKeyDown = rtl.createCallback(pas.PAT_u.frmMain,"edtLIUsernameKeyDown");
    pas.PAT_u.frmMain.edtLIPassword = pas["Vcl.StdCtrls"].TEdit.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.edtLIPassword.FName = "edtLIPassword";
    $mod.Place(pas.PAT_u.frmMain.edtLIPassword.H,pas.PAT_u.frmMain.tsLogin.H,'{"x": 264, "y": 248, "w": 282, "h": 33, "textHint": "Password", "hint": "Enter your password (Max 40 characters)", "showHint": true, "password": true, "color": 16777215, "fontPx": 21, "fontName": "Rob' + 'oto", "fontColor": 0, "bold": true, "underline": false, "center": true}');
    pas.PAT_u.frmMain.edtLIPassword.OnChange = rtl.createCallback(pas.PAT_u.frmMain,"edtLIPasswordChange");
    pas.PAT_u.frmMain.edtLIPassword.OnKeyDown = rtl.createCallback(pas.PAT_u.frmMain,"edtLIUsernameKeyDown");
    pas.PAT_u.frmMain.btnLIShowHide = pas["Vcl.Buttons"].TBitBtn.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.btnLIShowHide.FName = "btnLIShowHide";
    $mod.Place(pas.PAT_u.frmMain.btnLIShowHide.H,pas.PAT_u.frmMain.tsLogin.H,'{"x": 548, "y": 251, "w": 43, "h": 28, "glyph": "dfm_frmmain_btnlishowhide"}');
    pas.PAT_u.frmMain.btnLIShowHide.OnClick = rtl.createCallback(pas.PAT_u.frmMain,"btnLIShowHideClick");
    pas.PAT_u.frmMain.tsSignUp = pas["Vcl.ComCtrls"].TTabSheet.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.tsSignUp.FName = "tsSignUp";
    $mod.Place(pas.PAT_u.frmMain.tsSignUp.H,pas.PAT_u.frmMain.pcMain.H,'{"x": 4, "y": 24, "w": 905, "h": 562}');
    pas.PAT_u.frmMain.tsSignUp.OnExit = rtl.createCallback(pas.PAT_u.frmMain,"tsSignUpExit");
    pas.PAT_u.frmMain.imgSUbg = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.imgSUbg.FName = "imgSUbg";
    $mod.Place(pas.PAT_u.frmMain.imgSUbg.H,pas.PAT_u.frmMain.tsSignUp.H,'{"x": 0, "y": 0, "w": 804, "h": 553, "pic": "dfm_frmmain_imgsubg", "stretch": true}');
    pas.PAT_u.frmMain.lblSUCaption = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.lblSUCaption.FName = "lblSUCaption";
    $mod.Place(pas.PAT_u.frmMain.lblSUCaption.H,pas.PAT_u.frmMain.tsSignUp.H,'{"x": 0, "y": 48, "w": 808, "h": 72, "autosize": false, "text": "Sign Up", "fontPx": 60, "fontName": "Roboto", "fontColor": 3316233, "bold": true, "underline": false, "center": true}');
    pas.PAT_u.frmMain.lblSUGender = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.lblSUGender.FName = "lblSUGender";
    $mod.Place(pas.PAT_u.frmMain.lblSUGender.H,pas.PAT_u.frmMain.tsSignUp.H,'{"x": 312, "y": 342, "w": 56, "h": 19, "text": "Gender:", "fontPx": 16, "fontName": "Roboto", "fontColor": 3316233, "bold": true, "underline": false}');
    pas.PAT_u.frmMain.imgSUSignUp = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.imgSUSignUp.FName = "imgSUSignUp";
    $mod.Place(pas.PAT_u.frmMain.imgSUSignUp.H,pas.PAT_u.frmMain.tsSignUp.H,'{"x": 320, "y": 444, "w": 186, "h": 49, "pic": "dfm_frmmain_imgsusignup", "stretch": true, "proportional": true}');
    pas.PAT_u.frmMain.lblSUSignUp = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.lblSUSignUp.FName = "lblSUSignUp";
    $mod.Place(pas.PAT_u.frmMain.lblSUSignUp.H,pas.PAT_u.frmMain.tsSignUp.H,'{"x": 320, "y": 444, "w": 186, "h": 49, "hint": "Create account", "autosize": false, "text": "Sign Up      ", "fontPx": 24, "fontName": "Roboto", "fontColor": 65280, "bold": true, "underline": false, ' + '"center": true, "layout": "tlCenter"}');
    pas.PAT_u.frmMain.lblSUSignUp.OnClick = rtl.createCallback(pas.PAT_u.frmMain,"lblSUSignUpClick");
    pas.PAT_u.frmMain.lblSULogin2 = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.lblSULogin2.FName = "lblSULogin2";
    $mod.Place(pas.PAT_u.frmMain.lblSULogin2.H,pas.PAT_u.frmMain.tsSignUp.H,'{"x": 471, "y": 411, "w": 40, "h": 19, "hint": "Go to login page", "text": "Login", "fontPx": 16, "fontName": "Roboto", "fontColor": 16711680, "bold": false, "underline": true, "cursor": 1}');
    pas.PAT_u.frmMain.lblSULogin2.OnClick = rtl.createCallback(pas.PAT_u.frmMain,"lblSULogin2Click");
    pas.PAT_u.frmMain.lblSULogin1 = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.lblSULogin1.FName = "lblSULogin1";
    $mod.Place(pas.PAT_u.frmMain.lblSULogin1.H,pas.PAT_u.frmMain.tsSignUp.H,'{"x": 282, "y": 411, "w": 183, "h": 19, "text": "Already have an account?"}');
    pas.PAT_u.frmMain.imgSUBack = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.imgSUBack.FName = "imgSUBack";
    $mod.Place(pas.PAT_u.frmMain.imgSUBack.H,pas.PAT_u.frmMain.tsSignUp.H,'{"x": 3, "y": 3, "w": 110, "h": 36, "pic": "dfm_frmmain_imgsuback", "stretch": true, "proportional": true, "hint": "Go to Startup page"}');
    pas.PAT_u.frmMain.imgSUBack.OnClick = rtl.createCallback(pas.PAT_u.frmMain,"imgBack4Click");
    pas.PAT_u.frmMain.edtSUUsername = pas["Vcl.StdCtrls"].TEdit.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.edtSUUsername.FName = "edtSUUsername";
    $mod.Place(pas.PAT_u.frmMain.edtSUUsername.H,pas.PAT_u.frmMain.tsSignUp.H,'{"x": 248, "y": 144, "w": 312, "h": 33, "maxLength": 30, "textHint": "Username", "hint": "Enter your username (Max 30 characters)", "showHint": true, "color": 16777215, "fontPx": 21, "fontName": "Robo' + 'to", "fontColor": 0, "bold": true, "underline": false, "center": true}');
    pas.PAT_u.frmMain.edtSUUsername.OnChange = rtl.createCallback(pas.PAT_u.frmMain,"edtLIUsernameChange");
    pas.PAT_u.frmMain.edtSUFirstName = pas["Vcl.StdCtrls"].TEdit.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.edtSUFirstName.FName = "edtSUFirstName";
    $mod.Place(pas.PAT_u.frmMain.edtSUFirstName.H,pas.PAT_u.frmMain.tsSignUp.H,'{"x": 248, "y": 183, "w": 153, "h": 33, "maxLength": 20, "textHint": "Firstname", "hint": "Enter your name (Max 20 characters)", "showHint": true, "color": 16777215, "fontPx": 21, "fontName": "Roboto"' + ', "fontColor": 0, "bold": true, "underline": false, "center": true}');
    pas.PAT_u.frmMain.edtSUFirstName.OnChange = rtl.createCallback(pas.PAT_u.frmMain,"edtSUFirstNameChange");
    pas.PAT_u.frmMain.edtSUSurname = pas["Vcl.StdCtrls"].TEdit.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.edtSUSurname.FName = "edtSUSurname";
    $mod.Place(pas.PAT_u.frmMain.edtSUSurname.H,pas.PAT_u.frmMain.tsSignUp.H,'{"x": 407, "y": 183, "w": 153, "h": 33, "maxLength": 20, "textHint": "Surname", "hint": "Enter your surname (Max 20 characters)", "showHint": true, "color": 16777215, "fontPx": 21, "fontName": "Roboto' + '", "fontColor": 0, "bold": true, "underline": false, "center": true}');
    pas.PAT_u.frmMain.edtSUSurname.OnChange = rtl.createCallback(pas.PAT_u.frmMain,"edtSUFirstNameChange");
    pas.PAT_u.frmMain.edtSUPassword = pas["Vcl.StdCtrls"].TEdit.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.edtSUPassword.FName = "edtSUPassword";
    $mod.Place(pas.PAT_u.frmMain.edtSUPassword.H,pas.PAT_u.frmMain.tsSignUp.H,'{"x": 248, "y": 261, "w": 312, "h": 33, "maxLength": 40, "textHint": "Password", "hint": "Enter your password (Max 40 characters)", "showHint": true, "password": true, "color": 16777215, "fontPx": 21,' + ' "fontName": "Roboto", "fontColor": 0, "bold": true, "underline": false, "center": true}');
    pas.PAT_u.frmMain.edtSUPassword.OnChange = rtl.createCallback(pas.PAT_u.frmMain,"edtLIPasswordChange");
    pas.PAT_u.frmMain.edtSUConfPassword = pas["Vcl.StdCtrls"].TEdit.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.edtSUConfPassword.FName = "edtSUConfPassword";
    $mod.Place(pas.PAT_u.frmMain.edtSUConfPassword.H,pas.PAT_u.frmMain.tsSignUp.H,'{"x": 248, "y": 300, "w": 312, "h": 33, "maxLength": 40, "textHint": "Confirm Password", "hint": "Confirm your password (Max 40 characters)", "showHint": true, "password": true, "color": 16777215, "fo' + 'ntPx": 21, "fontName": "Roboto", "fontColor": 0, "bold": true, "underline": false, "center": true}');
    pas.PAT_u.frmMain.edtSUConfPassword.OnChange = rtl.createCallback(pas.PAT_u.frmMain,"edtLIPasswordChange");
    pas.PAT_u.frmMain.cbxSUGender = pas["Vcl.StdCtrls"].TComboBox.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.cbxSUGender.FName = "cbxSUGender";
    $mod.Place(pas.PAT_u.frmMain.cbxSUGender.H,pas.PAT_u.frmMain.tsSignUp.H,'{"x": 374, "y": 336, "w": 113, "h": 33, "hint": "Choose your gender", "items": ["Male", "Female", "Other"], "fontPx": 21, "fontName": "Roboto", "fontColor": 0, "bold": true, "underline": false}');
    pas.PAT_u.frmMain.chkSUAdminPass = pas["Vcl.StdCtrls"].TCheckBox.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.chkSUAdminPass.FName = "chkSUAdminPass";
    $mod.Place(pas.PAT_u.frmMain.chkSUAdminPass.H,pas.PAT_u.frmMain.tsSignUp.H,'{"x": 248, "y": 382, "w": 73, "h": 17, "hint": "Check if you would like to become an admin", "text": "Admin:", "fontPx": 16, "fontName": "Roboto", "fontColor": 3316233, "bold": true, "underline": fals' + "e}");
    pas.PAT_u.frmMain.chkSUAdminPass.OnClick = rtl.createCallback(pas.PAT_u.frmMain,"chkSUAdminPassClick");
    pas.PAT_u.frmMain.edtSUAdminPass = pas["Vcl.StdCtrls"].TEdit.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.edtSUAdminPass.FName = "edtSUAdminPass";
    $mod.Place(pas.PAT_u.frmMain.edtSUAdminPass.H,pas.PAT_u.frmMain.tsSignUp.H,'{"x": 320, "y": 372, "w": 240, "h": 33, "enabled": false, "maxLength": 40, "textHint": "Admin Password", "hint": "Enter the admin password if you wish to become admin (Max 40 characters)", "showHint":' + ' true, "color": 16777215, "fontPx": 21, "fontName": "Roboto", "fontColor": 0, "bold": true, "underline": false, "center": true}');
    pas.PAT_u.frmMain.edtSUAdminPass.OnChange = rtl.createCallback(pas.PAT_u.frmMain,"edtLIPasswordChange");
    pas.PAT_u.frmMain.edtSUPhoneNumber = pas["Vcl.StdCtrls"].TEdit.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.edtSUPhoneNumber.FName = "edtSUPhoneNumber";
    $mod.Place(pas.PAT_u.frmMain.edtSUPhoneNumber.H,pas.PAT_u.frmMain.tsSignUp.H,'{"x": 248, "y": 222, "w": 312, "h": 33, "maxLength": 10, "textHint": "Phone Number", "hint": "Enter your Phone number (10 characters)", "numbersOnly": true, "color": 16777215, "fontPx": 21, "fontName"' + ': "Roboto", "fontColor": 0, "bold": true, "underline": false, "center": true}');
    pas.PAT_u.frmMain.btnSUShowHide = pas["Vcl.Buttons"].TBitBtn.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.btnSUShowHide.FName = "btnSUShowHide";
    $mod.Place(pas.PAT_u.frmMain.btnSUShowHide.H,pas.PAT_u.frmMain.tsSignUp.H,'{"x": 562, "y": 264, "w": 43, "h": 28, "glyph": "dfm_frmmain_btnsushowhide"}');
    pas.PAT_u.frmMain.btnSUShowHide.OnClick = rtl.createCallback(pas.PAT_u.frmMain,"btnSUShowHideClick");
    pas.PAT_u.frmMain.btnSUConfShowHide = pas["Vcl.Buttons"].TBitBtn.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.btnSUConfShowHide.FName = "btnSUConfShowHide";
    $mod.Place(pas.PAT_u.frmMain.btnSUConfShowHide.H,pas.PAT_u.frmMain.tsSignUp.H,'{"x": 562, "y": 303, "w": 43, "h": 28, "glyph": "dfm_frmmain_btnsuconfshowhide"}');
    pas.PAT_u.frmMain.btnSUConfShowHide.OnClick = rtl.createCallback(pas.PAT_u.frmMain,"btnSUConfShowHideClick");
    pas.PAT_u.frmMain.tsWelcome = pas["Vcl.ComCtrls"].TTabSheet.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.tsWelcome.FName = "tsWelcome";
    $mod.Place(pas.PAT_u.frmMain.tsWelcome.H,pas.PAT_u.frmMain.pcMain.H,'{"x": 4, "y": 24, "w": 905, "h": 562}');
    pas.PAT_u.frmMain.tsWelcome.OnExit = rtl.createCallback(pas.PAT_u.frmMain,"tsWelcomeExit");
    pas.PAT_u.frmMain.imgWCBG = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.imgWCBG.FName = "imgWCBG";
    $mod.Place(pas.PAT_u.frmMain.imgWCBG.H,pas.PAT_u.frmMain.tsWelcome.H,'{"x": 0, "y": 0, "w": 804, "h": 556, "pic": "dfm_frmmain_imgwcbg", "stretch": true}');
    pas.PAT_u.frmMain.lblWCUsername = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.lblWCUsername.FName = "lblWCUsername";
    $mod.Place(pas.PAT_u.frmMain.lblWCUsername.H,pas.PAT_u.frmMain.tsWelcome.H,'{"x": 0, "y": 48, "w": 793, "h": 113, "autosize": false, "text": "Welcome", "color": 0, "fontPx": 40, "fontName": "Roboto", "fontColor": 3316233, "bold": true, "underline": false, "center": true, "lay' + 'out": "tlCenter"}');
    pas.PAT_u.frmMain.imgWCShop = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.imgWCShop.FName = "imgWCShop";
    $mod.Place(pas.PAT_u.frmMain.imgWCShop.H,pas.PAT_u.frmMain.tsWelcome.H,'{"x": 293, "y": 244, "w": 209, "h": 53, "pic": "dfm_frmmain_imgwcshop", "stretch": true, "proportional": true}');
    pas.PAT_u.frmMain.imgWCProducts = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.imgWCProducts.FName = "imgWCProducts";
    $mod.Place(pas.PAT_u.frmMain.imgWCProducts.H,pas.PAT_u.frmMain.tsWelcome.H,'{"x": 293, "y": 316, "w": 209, "h": 53, "pic": "dfm_frmmain_imgwcproducts", "stretch": true, "proportional": true}');
    pas.PAT_u.frmMain.imgWCProfile = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.imgWCProfile.FName = "imgWCProfile";
    $mod.Place(pas.PAT_u.frmMain.imgWCProfile.H,pas.PAT_u.frmMain.tsWelcome.H,'{"x": 293, "y": 388, "w": 209, "h": 53, "pic": "dfm_frmmain_imgwcprofile", "stretch": true, "proportional": true}');
    pas.PAT_u.frmMain.lblWCShop = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.lblWCShop.FName = "lblWCShop";
    $mod.Place(pas.PAT_u.frmMain.lblWCShop.H,pas.PAT_u.frmMain.tsWelcome.H,'{"x": 293, "y": 244, "w": 209, "h": 53, "hint": "View shop", "autosize": false, "text": "  Shop        ", "fontPx": 35, "fontName": "Roboto", "fontColor": 65280, "bold": true, "underline": false, "cen' + 'ter": true, "layout": "tlCenter"}');
    pas.PAT_u.frmMain.lblWCShop.OnClick = rtl.createCallback(pas.PAT_u.frmMain,"lblWCShopClick");
    pas.PAT_u.frmMain.lblWCProfile = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.lblWCProfile.FName = "lblWCProfile";
    $mod.Place(pas.PAT_u.frmMain.lblWCProfile.H,pas.PAT_u.frmMain.tsWelcome.H,'{"x": 293, "y": 388, "w": 209, "h": 58, "hint": "View your own profile", "wrap": true, "autosize": false, "text": "  Profile         ", "fontPx": 35, "fontName": "Roboto", "fontColor": 65280, "bold": ' + 'true, "underline": false, "center": true, "layout": "tlCenter"}');
    pas.PAT_u.frmMain.lblWCProfile.OnClick = rtl.createCallback(pas.PAT_u.frmMain,"lblWCProfileClick");
    pas.PAT_u.frmMain.lblWCProducts = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.lblWCProducts.FName = "lblWCProducts";
    $mod.Place(pas.PAT_u.frmMain.lblWCProducts.H,pas.PAT_u.frmMain.tsWelcome.H,'{"x": 293, "y": 316, "w": 209, "h": 53, "hint": "View Products that you are currently selling", "wrap": true, "autosize": false, "text": "        My                    Products          ", "fontPx": 2' + '0, "fontName": "Roboto", "fontColor": 65280, "bold": true, "underline": false, "center": true, "layout": "tlCenter"}');
    pas.PAT_u.frmMain.lblWCProducts.OnClick = rtl.createCallback(pas.PAT_u.frmMain,"lblWCProductsClick");
    pas.PAT_u.frmMain.imgBack7 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.imgBack7.FName = "imgBack7";
    $mod.Place(pas.PAT_u.frmMain.imgBack7.H,pas.PAT_u.frmMain.tsWelcome.H,'{"x": 3, "y": 3, "w": 110, "h": 36, "pic": "dfm_frmmain_imgback7", "stretch": true, "proportional": true}');
    pas.PAT_u.frmMain.imgBack7.OnClick = rtl.createCallback(pas.PAT_u.frmMain,"imgBack4Click");
    pas.PAT_u.frmMain.lblWCBack = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.lblWCBack.FName = "lblWCBack";
    $mod.Place(pas.PAT_u.frmMain.lblWCBack.H,pas.PAT_u.frmMain.tsWelcome.H,'{"x": 5, "y": 0, "w": 108, "h": 42, "hint": "Log out of your account", "wrap": true, "autosize": false, "text": "Log out        ", "fontPx": 15, "fontName": "Roboto", "fontColor": 65280, "bold": true,' + ' "underline": false, "center": true, "layout": "tlCenter"}');
    pas.PAT_u.frmMain.lblWCBack.OnClick = rtl.createCallback(pas.PAT_u.frmMain,"lblFSLoginClick");
    pas.PAT_u.frmMain.tsProfile = pas["Vcl.ComCtrls"].TTabSheet.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.tsProfile.FName = "tsProfile";
    $mod.Place(pas.PAT_u.frmMain.tsProfile.H,pas.PAT_u.frmMain.pcMain.H,'{"x": 4, "y": 24, "w": 905, "h": 562}');
    pas.PAT_u.frmMain.tsProfile.OnExit = rtl.createCallback(pas.PAT_u.frmMain,"tsProfileExit");
    pas.PAT_u.frmMain.imgProfileBackground = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.imgProfileBackground.FName = "imgProfileBackground";
    $mod.Place(pas.PAT_u.frmMain.imgProfileBackground.H,pas.PAT_u.frmMain.tsProfile.H,'{"x": 0, "y": 0, "w": 804, "h": 556, "pic": "dfm_frmmain_imgprofilebackground", "stretch": true}');
    pas.PAT_u.frmMain.lblPStatistic = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.lblPStatistic.FName = "lblPStatistic";
    $mod.Place(pas.PAT_u.frmMain.lblPStatistic.H,pas.PAT_u.frmMain.tsProfile.H,'{"x": 238, "y": 223, "w": 353, "h": 23, "autosize": false, "text": "<Chosen statistic to display>", "fontPx": 19, "fontName": "Roboto", "fontColor": 0, "bold": true, "underline": false, "center": true' + "}");
    pas.PAT_u.frmMain.imgPBack = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.imgPBack.FName = "imgPBack";
    $mod.Place(pas.PAT_u.frmMain.imgPBack.H,pas.PAT_u.frmMain.tsProfile.H,'{"x": 0, "y": 3, "w": 110, "h": 36, "pic": "dfm_frmmain_imgpback", "stretch": true, "proportional": true}');
    pas.PAT_u.frmMain.imgPBack.OnClick = rtl.createCallback(pas.PAT_u.frmMain,"imgPBackClick");
    pas.PAT_u.frmMain.imgPTransactions = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.imgPTransactions.FName = "imgPTransactions";
    $mod.Place(pas.PAT_u.frmMain.imgPTransactions.H,pas.PAT_u.frmMain.tsProfile.H,'{"x": 328, "y": 138, "w": 161, "h": 42, "pic": "dfm_frmmain_imgptransactions", "stretch": true, "proportional": true}');
    pas.PAT_u.frmMain.lblPTransactions = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.lblPTransactions.FName = "lblPTransactions";
    $mod.Place(pas.PAT_u.frmMain.lblPTransactions.H,pas.PAT_u.frmMain.tsProfile.H,'{"x": 328, "y": 138, "w": 161, "h": 42, "wrap": true, "autosize": false, "text": "      See               transactions         ", "fontPx": 17, "fontName": "Roboto", "fontColor": 65280, "bold": true, ' + '"underline": false, "center": true, "layout": "tlCenter"}');
    pas.PAT_u.frmMain.lblPTransactions.OnClick = rtl.createCallback(pas.PAT_u.frmMain,"lblPTransactionsClick");
    pas.PAT_u.frmMain.cbxPStatistic = pas["Vcl.StdCtrls"].TComboBox.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.cbxPStatistic.FName = "cbxPStatistic";
    $mod.Place(pas.PAT_u.frmMain.cbxPStatistic.H,pas.PAT_u.frmMain.tsProfile.H,'{"x": 248, "y": 190, "w": 329, "h": 27, "items": ["My best selling products", "My favourite products", "Total expenditure perproduct", "Total earnings per product", "Total earnings"], "textValue": "To' + 'tal earnings"}');
    pas.PAT_u.frmMain.cbxPStatistic.OnClick = rtl.createCallback(pas.PAT_u.frmMain,"cbxPStatisticClick");
    pas.PAT_u.frmMain.dbgrdPStatistics = pas["Vcl.DBGrids"].TDBGrid.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.dbgrdPStatistics.FName = "dbgrdPStatistics";
    $mod.Place(pas.PAT_u.frmMain.dbgrdPStatistics.H,pas.PAT_u.frmMain.tsProfile.H,'{"x": 27, "y": 248, "w": 750, "h": 281, "readonly": true, "fontPx": 13, "fontName": "Roboto", "fontColor": 0, "bold": false, "underline": false}');
    pas.PAT_u.frmMain.pnlPBalance = pas["Vcl.ExtCtrls"].TPanel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.pnlPBalance.FName = "pnlPBalance";
    $mod.Place(pas.PAT_u.frmMain.pnlPBalance.H,pas.PAT_u.frmMain.tsProfile.H,'{"x": 288, "y": 0, "w": 241, "h": 130}');
    pas.PAT_u.frmMain.lblPInfo1 = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.lblPInfo1.FName = "lblPInfo1";
    $mod.Place(pas.PAT_u.frmMain.lblPInfo1.H,pas.PAT_u.frmMain.pnlPBalance.H,'{"x": 8, "y": 16, "w": 118, "h": 19, "text": "Current Balance:"}');
    pas.PAT_u.frmMain.lblPInfo2 = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.lblPInfo2.FName = "lblPInfo2";
    $mod.Place(pas.PAT_u.frmMain.lblPInfo2.H,pas.PAT_u.frmMain.pnlPBalance.H,'{"x": 8, "y": 41, "w": 110, "h": 19, "text": "Add to balance:"}');
    pas.PAT_u.frmMain.lblPInfo3 = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.lblPInfo3.FName = "lblPInfo3";
    $mod.Place(pas.PAT_u.frmMain.lblPInfo3.H,pas.PAT_u.frmMain.pnlPBalance.H,'{"x": 8, "y": 75, "w": 96, "h": 19, "text": "New Balance:"}');
    pas.PAT_u.frmMain.lblPCurrentBalance = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.lblPCurrentBalance.FName = "lblPCurrentBalance";
    $mod.Place(pas.PAT_u.frmMain.lblPCurrentBalance.H,pas.PAT_u.frmMain.pnlPBalance.H,'{"x": 132, "y": 16, "w": 109, "h": 19, "autosize": false, "text": "100000 points"}');
    pas.PAT_u.frmMain.lblPNewBalance = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.lblPNewBalance.FName = "lblPNewBalance";
    $mod.Place(pas.PAT_u.frmMain.lblPNewBalance.H,pas.PAT_u.frmMain.pnlPBalance.H,'{"x": 110, "y": 75, "w": 115, "h": 19, "autosize": false, "text": "10000 points"}');
    pas.PAT_u.frmMain.sedPAddBalance = pas["Vcl.Samples.Spin"].TSpinEdit.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.sedPAddBalance.FName = "sedPAddBalance";
    $mod.Place(pas.PAT_u.frmMain.sedPAddBalance.H,pas.PAT_u.frmMain.pnlPBalance.H,'{"x": 124, "y": 40, "w": 77, "h": 24, "min": 0, "max": 10000, "value": 0, "fontPx": 13, "fontName": "Roboto", "fontColor": 0, "bold": false, "underline": false}');
    pas.PAT_u.frmMain.sedPAddBalance.OnChange = rtl.createCallback(pas.PAT_u.frmMain,"sedPAddBalanceChange");
    pas.PAT_u.frmMain.btnPAddPoints = pas["Vcl.StdCtrls"].TButton.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.btnPAddPoints.FName = "btnPAddPoints";
    $mod.Place(pas.PAT_u.frmMain.btnPAddPoints.H,pas.PAT_u.frmMain.pnlPBalance.H,'{"x": 24, "y": 100, "w": 185, "h": 25, "text": "Add Store points"}');
    pas.PAT_u.frmMain.btnPAddPoints.OnClick = rtl.createCallback(pas.PAT_u.frmMain,"btnPAddPointsClick");
    pas.PAT_u.frmMain.tsAddToStore = pas["Vcl.ComCtrls"].TTabSheet.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.tsAddToStore.FName = "tsAddToStore";
    $mod.Place(pas.PAT_u.frmMain.tsAddToStore.H,pas.PAT_u.frmMain.pcMain.H,'{"x": 4, "y": 24, "w": 905, "h": 562}');
    pas.PAT_u.frmMain.imgATSBG = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.imgATSBG.FName = "imgATSBG";
    $mod.Place(pas.PAT_u.frmMain.imgATSBG.H,pas.PAT_u.frmMain.tsAddToStore.H,'{"x": 0, "y": 0, "w": 804, "h": 556, "pic": "dfm_frmmain_imgatsbg", "stretch": true}');
    pas.PAT_u.frmMain.imgATSProductLogo = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.imgATSProductLogo.FName = "imgATSProductLogo";
    $mod.Place(pas.PAT_u.frmMain.imgATSProductLogo.H,pas.PAT_u.frmMain.tsAddToStore.H,'{"x": 63, "y": 133, "w": 329, "h": 309, "pic": "dfm_frmmain_imgatsproductlogo", "stretch": true, "proportional": true, "center": true, "hint": "Logo of product (Must be png image)"}');
    pas.PAT_u.frmMain.lblATSDelivery = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.lblATSDelivery.FName = "lblATSDelivery";
    $mod.Place(pas.PAT_u.frmMain.lblATSDelivery.H,pas.PAT_u.frmMain.tsAddToStore.H,'{"x": 498, "y": 183, "w": 167, "h": 19, "autosize": false, "text": "Expected delivery time:", "center": true}');
    pas.PAT_u.frmMain.lblATSDays = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.lblATSDays.FName = "lblATSDays";
    $mod.Place(pas.PAT_u.frmMain.lblATSDays.H,pas.PAT_u.frmMain.tsAddToStore.H,'{"x": 713, "y": 183, "w": 41, "h": 19, "text": "hours"}');
    pas.PAT_u.frmMain.lblATSDescription = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.lblATSDescription.FName = "lblATSDescription";
    $mod.Place(pas.PAT_u.frmMain.lblATSDescription.H,pas.PAT_u.frmMain.tsAddToStore.H,'{"x": 573, "y": 243, "w": 85, "h": 19, "text": "Description:", "center": true}');
    pas.PAT_u.frmMain.imgATSAddProduct = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.imgATSAddProduct.FName = "imgATSAddProduct";
    $mod.Place(pas.PAT_u.frmMain.imgATSAddProduct.H,pas.PAT_u.frmMain.tsAddToStore.H,'{"x": 539, "y": 449, "w": 161, "h": 42, "pic": "dfm_frmmain_imgatsaddproduct", "stretch": true, "proportional": true}');
    pas.PAT_u.frmMain.lblATSAddProduct = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.lblATSAddProduct.FName = "lblATSAddProduct";
    $mod.Place(pas.PAT_u.frmMain.lblATSAddProduct.H,pas.PAT_u.frmMain.tsAddToStore.H,'{"x": 539, "y": 449, "w": 161, "h": 42, "wrap": true, "autosize": false, "text": "Add Product           ", "fontPx": 17, "fontName": "Roboto", "fontColor": 65280, "bold": true, "underline": false, "ce' + 'nter": true, "layout": "tlCenter"}');
    pas.PAT_u.frmMain.lblATSAddProduct.OnClick = rtl.createCallback(pas.PAT_u.frmMain,"lblATSAddProductClick");
    pas.PAT_u.frmMain.imgATSBack = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.imgATSBack.FName = "imgATSBack";
    $mod.Place(pas.PAT_u.frmMain.imgATSBack.H,pas.PAT_u.frmMain.tsAddToStore.H,'{"x": 3, "y": 3, "w": 110, "h": 36, "pic": "dfm_frmmain_imgatsback", "stretch": true, "proportional": true}');
    pas.PAT_u.frmMain.imgATSBack.OnClick = rtl.createCallback(pas.PAT_u.frmMain,"imgATSBackClick");
    pas.PAT_u.frmMain.lblATSPrice1 = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.lblATSPrice1.FName = "lblATSPrice1";
    $mod.Place(pas.PAT_u.frmMain.lblATSPrice1.H,pas.PAT_u.frmMain.tsAddToStore.H,'{"x": 498, "y": 218, "w": 118, "h": 19, "text": "Price of Product:"}');
    pas.PAT_u.frmMain.lblATSPrice2 = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.lblATSPrice2.FName = "lblATSPrice2";
    $mod.Place(pas.PAT_u.frmMain.lblATSPrice2.H,pas.PAT_u.frmMain.tsAddToStore.H,'{"x": 670, "y": 218, "w": 44, "h": 19, "text": "points"}');
    pas.PAT_u.frmMain.edtATSProductName = pas["Vcl.StdCtrls"].TEdit.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.edtATSProductName.FName = "edtATSProductName";
    $mod.Place(pas.PAT_u.frmMain.edtATSProductName.H,pas.PAT_u.frmMain.tsAddToStore.H,'{"x": 498, "y": 119, "w": 260, "h": 27, "maxLength": 30, "textHint": "Name of Product", "hint": "Name of product (Max 30 characters)"}');
    pas.PAT_u.frmMain.edtATSProductName.OnChange = rtl.createCallback(pas.PAT_u.frmMain,"edtATSProductNameChange");
    pas.PAT_u.frmMain.sedATSDeliveryTime = pas["Vcl.Samples.Spin"].TSpinEdit.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.sedATSDeliveryTime.FName = "sedATSDeliveryTime";
    $mod.Place(pas.PAT_u.frmMain.sedATSDeliveryTime.H,pas.PAT_u.frmMain.tsAddToStore.H,'{"x": 663, "y": 180, "w": 47, "h": 23, "hint": "Expected delivery time of product (Max 480 hours)", "min": 0, "max": 480, "value": 0, "fontPx": 12, "fontName": "Roboto", "fontColor": 0, "bold": false,' + ' "underline": false}');
    pas.PAT_u.frmMain.edtATSLocation = pas["Vcl.StdCtrls"].TEdit.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.edtATSLocation.FName = "edtATSLocation";
    $mod.Place(pas.PAT_u.frmMain.edtATSLocation.H,pas.PAT_u.frmMain.tsAddToStore.H,'{"x": 498, "y": 152, "w": 260, "h": 27, "maxLength": 40, "textHint": "Pick-up location", "hint": "Pickup location of product (Max 40 characters)"}');
    pas.PAT_u.frmMain.edtATSLocation.OnChange = rtl.createCallback(pas.PAT_u.frmMain,"edtATSLocationChange");
    pas.PAT_u.frmMain.memATSDescription = pas["Vcl.StdCtrls"].TMemo.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.memATSDescription.FName = "memATSDescription";
    $mod.Place(pas.PAT_u.frmMain.memATSDescription.H,pas.PAT_u.frmMain.tsAddToStore.H,'{"x": 498, "y": 262, "w": 249, "h": 176, "maxLength": 1000, "hint": "Description of prodcut (Max 1000 characters)", "wrap": false, "fontPx": 12, "fontName": "Roboto", "fontColor": 0, "bold": false, "u' + 'nderline": false}');
    pas.PAT_u.frmMain.btnATSAddPicture = pas["Vcl.StdCtrls"].TButton.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.btnATSAddPicture.FName = "btnATSAddPicture";
    $mod.Place(pas.PAT_u.frmMain.btnATSAddPicture.H,pas.PAT_u.frmMain.tsAddToStore.H,'{"x": 63, "y": 92, "w": 329, "h": 25, "text": "Add product picture"}');
    pas.PAT_u.frmMain.btnATSAddPicture.OnClick = rtl.createCallback(pas.PAT_u.frmMain,"btnATSAddPictureClick");
    pas.PAT_u.frmMain.btnATSRemovePicture = pas["Vcl.StdCtrls"].TButton.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.btnATSRemovePicture.FName = "btnATSRemovePicture";
    $mod.Place(pas.PAT_u.frmMain.btnATSRemovePicture.H,pas.PAT_u.frmMain.tsAddToStore.H,'{"x": 63, "y": 455, "w": 329, "h": 25, "text": "Remove Picture"}');
    pas.PAT_u.frmMain.btnATSRemovePicture.OnClick = rtl.createCallback(pas.PAT_u.frmMain,"btnATSRemovePictureClick");
    pas.PAT_u.frmMain.sedATSPrice = pas["Vcl.Samples.Spin"].TSpinEdit.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.sedATSPrice.FName = "sedATSPrice";
    $mod.Place(pas.PAT_u.frmMain.sedATSPrice.H,pas.PAT_u.frmMain.tsAddToStore.H,'{"x": 617, "y": 217, "w": 51, "h": 23, "hint": "Price of product (Max 9999 points)", "min": 0, "max": 9999, "value": 0, "fontPx": 12, "fontName": "Roboto", "fontColor": 0, "bold": false, "underline": ' + "false}");
    pas.PAT_u.frmMain.tsListProducts = pas["Vcl.ComCtrls"].TTabSheet.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.tsListProducts.FName = "tsListProducts";
    $mod.Place(pas.PAT_u.frmMain.tsListProducts.H,pas.PAT_u.frmMain.pcMain.H,'{"x": 4, "y": 24, "w": 905, "h": 562}');
    pas.PAT_u.frmMain.imgLPbg = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.imgLPbg.FName = "imgLPbg";
    $mod.Place(pas.PAT_u.frmMain.imgLPbg.H,pas.PAT_u.frmMain.tsListProducts.H,'{"x": 3, "y": 0, "w": 804, "h": 556, "pic": "dfm_frmmain_imglpbg", "stretch": true}');
    pas.PAT_u.frmMain.lblLPTitle = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.lblLPTitle.FName = "lblLPTitle";
    $mod.Place(pas.PAT_u.frmMain.lblLPTitle.H,pas.PAT_u.frmMain.tsListProducts.H,'{"x": 320, "y": 11, "w": 151, "h": 44, "text": "Products", "fontPx": 37, "fontName": "Roboto", "fontColor": 32768, "bold": true, "underline": false}');
    pas.PAT_u.frmMain.imgLPBack = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.imgLPBack.FName = "imgLPBack";
    $mod.Place(pas.PAT_u.frmMain.imgLPBack.H,pas.PAT_u.frmMain.tsListProducts.H,'{"x": 3, "y": 3, "w": 110, "h": 36, "pic": "dfm_frmmain_imglpback", "stretch": true, "proportional": true}');
    pas.PAT_u.frmMain.imgLPBack.OnClick = rtl.createCallback(pas.PAT_u.frmMain,"imgLPBackClick");
    pas.PAT_u.frmMain.lblLPNavigation = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.lblLPNavigation.FName = "lblLPNavigation";
    $mod.Place(pas.PAT_u.frmMain.lblLPNavigation.H,pas.PAT_u.frmMain.tsListProducts.H,'{"x": 600, "y": 160, "w": 131, "h": 19, "text": "Navigate Products"}');
    pas.PAT_u.frmMain.pnlLPProduct1 = pas["Vcl.ExtCtrls"].TPanel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.pnlLPProduct1.FName = "pnlLPProduct1";
    $mod.Place(pas.PAT_u.frmMain.pnlLPProduct1.H,pas.PAT_u.frmMain.tsListProducts.H,'{"x": 24, "y": 88, "w": 465, "h": 105, "color": 16777215}');
    pas.PAT_u.frmMain.lblLPPrice1 = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.lblLPPrice1.FName = "lblLPPrice1";
    $mod.Place(pas.PAT_u.frmMain.lblLPPrice1.H,pas.PAT_u.frmMain.pnlLPProduct1.H,'{"x": 8, "y": 67, "w": 137, "h": 19, "autosize": false, "text": "<Price>", "color": 15790320, "fontPx": 16, "fontName": "Roboto", "fontColor": 0, "bold": true, "underline": false, "center": true}');
    pas.PAT_u.frmMain.lblLPName1 = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.lblLPName1.FName = "lblLPName1";
    $mod.Place(pas.PAT_u.frmMain.lblLPName1.H,pas.PAT_u.frmMain.pnlLPProduct1.H,'{"x": 153, "y": 4, "w": 246, "h": 19, "hint": "Product\\u0027s name", "autosize": false, "text": "<ProductName>", "fontPx": 13, "fontName": "Roboto", "fontColor": 0, "bold": true, "underline": false, "' + 'center": true}');
    pas.PAT_u.frmMain.lblLPText1 = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.lblLPText1.FName = "lblLPText1";
    $mod.Place(pas.PAT_u.frmMain.lblLPText1.H,pas.PAT_u.frmMain.pnlLPProduct1.H,'{"x": 410, "y": 47, "w": 45, "h": 20, "wrap": true, "autosize": false, "text": "Score:"}');
    pas.PAT_u.frmMain.lblLPScore1 = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.lblLPScore1.FName = "lblLPScore1";
    $mod.Place(pas.PAT_u.frmMain.lblLPScore1.H,pas.PAT_u.frmMain.pnlLPProduct1.H,'{"x": 411, "y": 66, "w": 22, "h": 19, "hint": "Product\\u0027s average review score", "showHint": true, "autosize": false, "text": "5"}');
    pas.PAT_u.frmMain.imgLPLogo1 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.imgLPLogo1.FName = "imgLPLogo1";
    $mod.Place(pas.PAT_u.frmMain.imgLPLogo1.H,pas.PAT_u.frmMain.pnlLPProduct1.H,'{"x": 8, "y": 6, "w": 133, "h": 59, "stretch": true, "proportional": true, "center": true, "hint": "Product\\u0027s logo"}');
    pas.PAT_u.frmMain.imgLPScore1 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.imgLPScore1.FName = "imgLPScore1";
    $mod.Place(pas.PAT_u.frmMain.imgLPScore1.H,pas.PAT_u.frmMain.pnlLPProduct1.H,'{"x": 435, "y": 64, "w": 20, "h": 20, "pic": "dfm_frmmain_imglpscore1", "stretch": true, "proportional": true}');
    pas.PAT_u.frmMain.lblLPStock1 = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.lblLPStock1.FName = "lblLPStock1";
    $mod.Place(pas.PAT_u.frmMain.lblLPStock1.H,pas.PAT_u.frmMain.pnlLPProduct1.H,'{"x": 405, "y": 89, "w": 36, "h": 15, "hint": "Product\\u0027s Stock", "text": "Stock:", "fontPx": 13, "fontName": "Roboto", "fontColor": 0, "bold": false, "underline": false}');
    pas.PAT_u.frmMain.btnLPView1 = pas["Vcl.StdCtrls"].TButton.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.btnLPView1.FName = "btnLPView1";
    $mod.Place(pas.PAT_u.frmMain.btnLPView1.H,pas.PAT_u.frmMain.pnlLPProduct1.H,'{"x": 8, "y": 85, "w": 137, "h": 18, "enabled": false, "text": "View Product", "fontPx": 13, "fontName": "Roboto", "fontColor": 0, "bold": false, "underline": false}');
    pas.PAT_u.frmMain.btnLPView1.OnClick = rtl.createCallback(pas.PAT_u.frmMain,"btnLPView1Click");
    pas.PAT_u.frmMain.btnLPWishlist1 = pas["Vcl.StdCtrls"].TButton.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.btnLPWishlist1.FName = "btnLPWishlist1";
    $mod.Place(pas.PAT_u.frmMain.btnLPWishlist1.H,pas.PAT_u.frmMain.pnlLPProduct1.H,'{"x": 405, "y": 0, "w": 57, "h": 23, "wrap": true, "text": "+ Wishlist", "fontPx": 11, "fontName": "Roboto", "fontColor": 0, "bold": true, "underline": false}');
    pas.PAT_u.frmMain.btnLPWishlist1.OnClick = rtl.createCallback(pas.PAT_u.frmMain,"btnLPWishlist1Click");
    pas.PAT_u.frmMain.memLPDescription1 = pas["Vcl.StdCtrls"].TMemo.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.memLPDescription1.FName = "memLPDescription1";
    $mod.Place(pas.PAT_u.frmMain.memLPDescription1.H,pas.PAT_u.frmMain.pnlLPProduct1.H,'{"x": 153, "y": 21, "w": 249, "h": 82, "hint": "Product\\u0027s description", "readonly": true, "fontPx": 12, "fontName": "Roboto", "fontColor": 0, "bold": false, "underline": false}');
    pas.PAT_u.frmMain.pnlLPProduct2 = pas["Vcl.ExtCtrls"].TPanel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.pnlLPProduct2.FName = "pnlLPProduct2";
    $mod.Place(pas.PAT_u.frmMain.pnlLPProduct2.H,pas.PAT_u.frmMain.tsListProducts.H,'{"x": 24, "y": 200, "w": 465, "h": 105, "color": 16777215}');
    pas.PAT_u.frmMain.imgLPLogo2 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.imgLPLogo2.FName = "imgLPLogo2";
    $mod.Place(pas.PAT_u.frmMain.imgLPLogo2.H,pas.PAT_u.frmMain.pnlLPProduct2.H,'{"x": 8, "y": 6, "w": 133, "h": 59, "stretch": true, "proportional": true, "center": true, "hint": "Product\\u0027s logo"}');
    pas.PAT_u.frmMain.lblLPPrice2 = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.lblLPPrice2.FName = "lblLPPrice2";
    $mod.Place(pas.PAT_u.frmMain.lblLPPrice2.H,pas.PAT_u.frmMain.pnlLPProduct2.H,'{"x": 8, "y": 67, "w": 137, "h": 19, "autosize": false, "text": "<Price>", "fontPx": 16, "fontName": "Roboto", "fontColor": 0, "bold": true, "underline": false, "center": true}');
    pas.PAT_u.frmMain.lblLPName2 = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.lblLPName2.FName = "lblLPName2";
    $mod.Place(pas.PAT_u.frmMain.lblLPName2.H,pas.PAT_u.frmMain.pnlLPProduct2.H,'{"x": 153, "y": 4, "w": 246, "h": 19, "hint": "Product\\u0027s name", "autosize": false, "text": "<ProductName>", "fontPx": 13, "fontName": "Roboto", "fontColor": 0, "bold": true, "underline": false, "' + 'center": true}');
    pas.PAT_u.frmMain.lblLPText2 = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.lblLPText2.FName = "lblLPText2";
    $mod.Place(pas.PAT_u.frmMain.lblLPText2.H,pas.PAT_u.frmMain.pnlLPProduct2.H,'{"x": 410, "y": 47, "w": 45, "h": 20, "wrap": true, "autosize": false, "text": "Score:"}');
    pas.PAT_u.frmMain.lblLPScore2 = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.lblLPScore2.FName = "lblLPScore2";
    $mod.Place(pas.PAT_u.frmMain.lblLPScore2.H,pas.PAT_u.frmMain.pnlLPProduct2.H,'{"x": 411, "y": 66, "w": 22, "h": 19, "hint": "Product\\u0027s average review score", "showHint": true, "autosize": false, "text": "5"}');
    pas.PAT_u.frmMain.imgLPScore2 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.imgLPScore2.FName = "imgLPScore2";
    $mod.Place(pas.PAT_u.frmMain.imgLPScore2.H,pas.PAT_u.frmMain.pnlLPProduct2.H,'{"x": 435, "y": 64, "w": 20, "h": 20, "pic": "dfm_frmmain_imglpscore2", "stretch": true, "proportional": true}');
    pas.PAT_u.frmMain.lblLPStock2 = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.lblLPStock2.FName = "lblLPStock2";
    $mod.Place(pas.PAT_u.frmMain.lblLPStock2.H,pas.PAT_u.frmMain.pnlLPProduct2.H,'{"x": 405, "y": 89, "w": 36, "h": 15, "hint": "Product\\u0027s Stock", "text": "Stock:", "fontPx": 13, "fontName": "Roboto", "fontColor": 0, "bold": false, "underline": false}');
    pas.PAT_u.frmMain.btnLPView2 = pas["Vcl.StdCtrls"].TButton.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.btnLPView2.FName = "btnLPView2";
    $mod.Place(pas.PAT_u.frmMain.btnLPView2.H,pas.PAT_u.frmMain.pnlLPProduct2.H,'{"x": 8, "y": 85, "w": 137, "h": 18, "enabled": false, "text": "View Product", "fontPx": 13, "fontName": "Roboto", "fontColor": 0, "bold": false, "underline": false}');
    pas.PAT_u.frmMain.btnLPView2.OnClick = rtl.createCallback(pas.PAT_u.frmMain,"btnLPView2Click");
    pas.PAT_u.frmMain.btnLPWishlist2 = pas["Vcl.StdCtrls"].TButton.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.btnLPWishlist2.FName = "btnLPWishlist2";
    $mod.Place(pas.PAT_u.frmMain.btnLPWishlist2.H,pas.PAT_u.frmMain.pnlLPProduct2.H,'{"x": 405, "y": 0, "w": 57, "h": 23, "wrap": true, "text": "+ Wishlist", "fontPx": 10, "fontName": "Roboto", "fontColor": 0, "bold": true, "underline": false}');
    pas.PAT_u.frmMain.btnLPWishlist2.OnClick = rtl.createCallback(pas.PAT_u.frmMain,"btnLPWishlist2Click");
    pas.PAT_u.frmMain.memLPDescription2 = pas["Vcl.StdCtrls"].TMemo.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.memLPDescription2.FName = "memLPDescription2";
    $mod.Place(pas.PAT_u.frmMain.memLPDescription2.H,pas.PAT_u.frmMain.pnlLPProduct2.H,'{"x": 153, "y": 21, "w": 249, "h": 82, "hint": "Product\\u0027s description", "readonly": true, "fontPx": 12, "fontName": "Roboto", "fontColor": 0, "bold": false, "underline": false}');
    pas.PAT_u.frmMain.pnlLPProduct3 = pas["Vcl.ExtCtrls"].TPanel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.pnlLPProduct3.FName = "pnlLPProduct3";
    $mod.Place(pas.PAT_u.frmMain.pnlLPProduct3.H,pas.PAT_u.frmMain.tsListProducts.H,'{"x": 24, "y": 312, "w": 465, "h": 105, "color": 16777215}');
    pas.PAT_u.frmMain.imgLPLogo3 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.imgLPLogo3.FName = "imgLPLogo3";
    $mod.Place(pas.PAT_u.frmMain.imgLPLogo3.H,pas.PAT_u.frmMain.pnlLPProduct3.H,'{"x": 8, "y": 6, "w": 133, "h": 59, "stretch": true, "proportional": true, "center": true, "hint": "Product\\u0027s logo"}');
    pas.PAT_u.frmMain.lblLPPrice3 = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.lblLPPrice3.FName = "lblLPPrice3";
    $mod.Place(pas.PAT_u.frmMain.lblLPPrice3.H,pas.PAT_u.frmMain.pnlLPProduct3.H,'{"x": 8, "y": 67, "w": 137, "h": 19, "autosize": false, "text": "<Price>", "fontPx": 16, "fontName": "Roboto", "fontColor": 0, "bold": true, "underline": false, "center": true}');
    pas.PAT_u.frmMain.lblLPName3 = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.lblLPName3.FName = "lblLPName3";
    $mod.Place(pas.PAT_u.frmMain.lblLPName3.H,pas.PAT_u.frmMain.pnlLPProduct3.H,'{"x": 153, "y": 4, "w": 246, "h": 19, "hint": "Product\\u0027s name", "autosize": false, "text": "<ProductName>", "fontPx": 13, "fontName": "Roboto", "fontColor": 0, "bold": true, "underline": false, "' + 'center": true}');
    pas.PAT_u.frmMain.lblLPText3 = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.lblLPText3.FName = "lblLPText3";
    $mod.Place(pas.PAT_u.frmMain.lblLPText3.H,pas.PAT_u.frmMain.pnlLPProduct3.H,'{"x": 410, "y": 47, "w": 45, "h": 20, "wrap": true, "autosize": false, "text": "Score:"}');
    pas.PAT_u.frmMain.lblLPScore3 = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.lblLPScore3.FName = "lblLPScore3";
    $mod.Place(pas.PAT_u.frmMain.lblLPScore3.H,pas.PAT_u.frmMain.pnlLPProduct3.H,'{"x": 411, "y": 66, "w": 22, "h": 19, "hint": "Product\\u0027s average review score", "showHint": true, "autosize": false, "text": "5"}');
    pas.PAT_u.frmMain.imgLPScore3 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.imgLPScore3.FName = "imgLPScore3";
    $mod.Place(pas.PAT_u.frmMain.imgLPScore3.H,pas.PAT_u.frmMain.pnlLPProduct3.H,'{"x": 435, "y": 64, "w": 20, "h": 20, "pic": "dfm_frmmain_imglpscore3", "stretch": true, "proportional": true}');
    pas.PAT_u.frmMain.lblLPStock3 = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.lblLPStock3.FName = "lblLPStock3";
    $mod.Place(pas.PAT_u.frmMain.lblLPStock3.H,pas.PAT_u.frmMain.pnlLPProduct3.H,'{"x": 405, "y": 89, "w": 36, "h": 15, "hint": "Product\\u0027s Stock", "text": "Stock:", "fontPx": 13, "fontName": "Roboto", "fontColor": 0, "bold": false, "underline": false}');
    pas.PAT_u.frmMain.btnLPView3 = pas["Vcl.StdCtrls"].TButton.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.btnLPView3.FName = "btnLPView3";
    $mod.Place(pas.PAT_u.frmMain.btnLPView3.H,pas.PAT_u.frmMain.pnlLPProduct3.H,'{"x": 8, "y": 85, "w": 137, "h": 18, "enabled": false, "text": "View Product", "fontPx": 13, "fontName": "Roboto", "fontColor": 0, "bold": false, "underline": false}');
    pas.PAT_u.frmMain.btnLPView3.OnClick = rtl.createCallback(pas.PAT_u.frmMain,"btnLPView3Click");
    pas.PAT_u.frmMain.btnLPWishlist3 = pas["Vcl.StdCtrls"].TButton.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.btnLPWishlist3.FName = "btnLPWishlist3";
    $mod.Place(pas.PAT_u.frmMain.btnLPWishlist3.H,pas.PAT_u.frmMain.pnlLPProduct3.H,'{"x": 405, "y": 0, "w": 57, "h": 23, "wrap": true, "text": "+ Wishlist", "fontPx": 10, "fontName": "Roboto", "fontColor": 0, "bold": true, "underline": false}');
    pas.PAT_u.frmMain.btnLPWishlist3.OnClick = rtl.createCallback(pas.PAT_u.frmMain,"btnLPWishlist3Click");
    pas.PAT_u.frmMain.memLPDescription3 = pas["Vcl.StdCtrls"].TMemo.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.memLPDescription3.FName = "memLPDescription3";
    $mod.Place(pas.PAT_u.frmMain.memLPDescription3.H,pas.PAT_u.frmMain.pnlLPProduct3.H,'{"x": 153, "y": 21, "w": 249, "h": 82, "hint": "Product\\u0027s description", "readonly": true, "fontPx": 12, "fontName": "Roboto", "fontColor": 0, "bold": false, "underline": false}');
    pas.PAT_u.frmMain.pnlLPProduct4 = pas["Vcl.ExtCtrls"].TPanel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.pnlLPProduct4.FName = "pnlLPProduct4";
    $mod.Place(pas.PAT_u.frmMain.pnlLPProduct4.H,pas.PAT_u.frmMain.tsListProducts.H,'{"x": 24, "y": 424, "w": 465, "h": 105, "color": 16777215}');
    pas.PAT_u.frmMain.imgLPLogo4 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.imgLPLogo4.FName = "imgLPLogo4";
    $mod.Place(pas.PAT_u.frmMain.imgLPLogo4.H,pas.PAT_u.frmMain.pnlLPProduct4.H,'{"x": 8, "y": 6, "w": 133, "h": 59, "stretch": true, "proportional": true, "center": true, "hint": "Product\\u0027s logo"}');
    pas.PAT_u.frmMain.lblLPPrice4 = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.lblLPPrice4.FName = "lblLPPrice4";
    $mod.Place(pas.PAT_u.frmMain.lblLPPrice4.H,pas.PAT_u.frmMain.pnlLPProduct4.H,'{"x": 8, "y": 67, "w": 137, "h": 19, "autosize": false, "text": "<Price>", "fontPx": 16, "fontName": "Roboto", "fontColor": 0, "bold": true, "underline": false, "center": true}');
    pas.PAT_u.frmMain.lblLPName4 = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.lblLPName4.FName = "lblLPName4";
    $mod.Place(pas.PAT_u.frmMain.lblLPName4.H,pas.PAT_u.frmMain.pnlLPProduct4.H,'{"x": 153, "y": 4, "w": 246, "h": 19, "hint": "Product\\u0027s name", "autosize": false, "text": "<ProductName>", "fontPx": 13, "fontName": "Roboto", "fontColor": 0, "bold": true, "underline": false, "' + 'center": true}');
    pas.PAT_u.frmMain.lblLPText4 = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.lblLPText4.FName = "lblLPText4";
    $mod.Place(pas.PAT_u.frmMain.lblLPText4.H,pas.PAT_u.frmMain.pnlLPProduct4.H,'{"x": 410, "y": 47, "w": 45, "h": 20, "wrap": true, "autosize": false, "text": "Score:"}');
    pas.PAT_u.frmMain.lblLPScore4 = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.lblLPScore4.FName = "lblLPScore4";
    $mod.Place(pas.PAT_u.frmMain.lblLPScore4.H,pas.PAT_u.frmMain.pnlLPProduct4.H,'{"x": 411, "y": 66, "w": 22, "h": 19, "hint": "Product\\u0027s average review score", "showHint": true, "autosize": false, "text": "5"}');
    pas.PAT_u.frmMain.imgLPScore4 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.imgLPScore4.FName = "imgLPScore4";
    $mod.Place(pas.PAT_u.frmMain.imgLPScore4.H,pas.PAT_u.frmMain.pnlLPProduct4.H,'{"x": 435, "y": 64, "w": 20, "h": 20, "pic": "dfm_frmmain_imglpscore4", "stretch": true, "proportional": true}');
    pas.PAT_u.frmMain.lblLPStock4 = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.lblLPStock4.FName = "lblLPStock4";
    $mod.Place(pas.PAT_u.frmMain.lblLPStock4.H,pas.PAT_u.frmMain.pnlLPProduct4.H,'{"x": 405, "y": 89, "w": 36, "h": 15, "hint": "Product\\u0027s Stock", "text": "Stock:", "fontPx": 13, "fontName": "Roboto", "fontColor": 0, "bold": false, "underline": false}');
    pas.PAT_u.frmMain.btnLPView4 = pas["Vcl.StdCtrls"].TButton.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.btnLPView4.FName = "btnLPView4";
    $mod.Place(pas.PAT_u.frmMain.btnLPView4.H,pas.PAT_u.frmMain.pnlLPProduct4.H,'{"x": 8, "y": 85, "w": 137, "h": 18, "enabled": false, "text": "View Product", "fontPx": 13, "fontName": "Roboto", "fontColor": 0, "bold": false, "underline": false}');
    pas.PAT_u.frmMain.btnLPView4.OnClick = rtl.createCallback(pas.PAT_u.frmMain,"btnLPView4Click");
    pas.PAT_u.frmMain.btnLPWishlist4 = pas["Vcl.StdCtrls"].TButton.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.btnLPWishlist4.FName = "btnLPWishlist4";
    $mod.Place(pas.PAT_u.frmMain.btnLPWishlist4.H,pas.PAT_u.frmMain.pnlLPProduct4.H,'{"x": 405, "y": 0, "w": 57, "h": 23, "wrap": true, "text": "+ Wishlist", "fontPx": 10, "fontName": "Roboto", "fontColor": 0, "bold": true, "underline": false}');
    pas.PAT_u.frmMain.btnLPWishlist4.OnClick = rtl.createCallback(pas.PAT_u.frmMain,"btnLPWishlist4Click");
    pas.PAT_u.frmMain.memLPDescription4 = pas["Vcl.StdCtrls"].TMemo.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.memLPDescription4.FName = "memLPDescription4";
    $mod.Place(pas.PAT_u.frmMain.memLPDescription4.H,pas.PAT_u.frmMain.pnlLPProduct4.H,'{"x": 153, "y": 21, "w": 249, "h": 82, "hint": "Product\\u0027s description", "readonly": true, "fontPx": 12, "fontName": "Roboto", "fontColor": 0, "bold": false, "underline": false}');
    pas.PAT_u.frmMain.edtLPSearch = pas["Vcl.StdCtrls"].TEdit.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.edtLPSearch.FName = "edtLPSearch";
    $mod.Place(pas.PAT_u.frmMain.edtLPSearch.H,pas.PAT_u.frmMain.tsListProducts.H,'{"x": 24, "y": 55, "w": 185, "h": 27, "maxLength": 30, "textHint": "Search", "hint": "Search for specific name or phrase"}');
    pas.PAT_u.frmMain.edtLPSearch.OnKeyDown = rtl.createCallback(pas.PAT_u.frmMain,"edtLPSearchKeyDown");
    pas.PAT_u.frmMain.btnLPSearch = pas["Vcl.Buttons"].TBitBtn.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.btnLPSearch.FName = "btnLPSearch";
    $mod.Place(pas.PAT_u.frmMain.btnLPSearch.H,pas.PAT_u.frmMain.tsListProducts.H,'{"x": 210, "y": 55, "w": 33, "h": 27, "glyph": "dfm_frmmain_btnlpsearch", "hint": "Search for specific name or phrase"}');
    pas.PAT_u.frmMain.btnLPSearch.OnClick = rtl.createCallback(pas.PAT_u.frmMain,"btnLPSearchClick");
    pas.PAT_u.frmMain.pnlLPSpecifications = pas["Vcl.ExtCtrls"].TPanel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.pnlLPSpecifications.FName = "pnlLPSpecifications";
    $mod.Place(pas.PAT_u.frmMain.pnlLPSpecifications.H,pas.PAT_u.frmMain.tsListProducts.H,'{"x": 560, "y": 216, "w": 217, "h": 146, "color": 65408}');
    pas.PAT_u.frmMain.cbxLPCategory = pas["Vcl.StdCtrls"].TComboBox.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.cbxLPCategory.FName = "cbxLPCategory";
    $mod.Place(pas.PAT_u.frmMain.cbxLPCategory.H,pas.PAT_u.frmMain.pnlLPSpecifications.H,'{"x": 8, "y": 6, "w": 201, "h": 27, "hint": "Choose category to filter list by", "items": ["All Products", "My Wishlist", "My Products", "Admin-Reviewed Products", "Choose Price range"], "textValue": ' + '"<Choose Category>", "fontPx": 16, "fontName": "Roboto", "fontColor": 0, "bold": false, "underline": false}');
    pas.PAT_u.frmMain.cbxLPCategory.OnChange = rtl.createCallback(pas.PAT_u.frmMain,"cbxLPCategoryChange");
    pas.PAT_u.frmMain.btnLPDisplay = pas["Vcl.StdCtrls"].TButton.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.btnLPDisplay.FName = "btnLPDisplay";
    $mod.Place(pas.PAT_u.frmMain.btnLPDisplay.H,pas.PAT_u.frmMain.pnlLPSpecifications.H,'{"x": 16, "y": 103, "w": 185, "h": 33, "hint": "Display list according to your selections", "text": "Display products", "fontPx": 24, "fontName": "Roboto", "fontColor": 0, "bold": true, "underline": f' + "alse}");
    pas.PAT_u.frmMain.btnLPDisplay.OnClick = rtl.createCallback(pas.PAT_u.frmMain,"btnLPDisplayClick");
    pas.PAT_u.frmMain.rgpLPSortType = pas["Vcl.ExtCtrls"].TRadioGroup.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.rgpLPSortType.FName = "rgpLPSortType";
    $mod.Place(pas.PAT_u.frmMain.rgpLPSortType.H,pas.PAT_u.frmMain.pnlLPSpecifications.H,'{"x": 0, "y": 56, "w": 220, "h": 41, "hint": "Choose how the list should be sorted", "items": ["Ascending", "Descending"], "columns": 2}');
    pas.PAT_u.frmMain.cbxLPSortBy = pas["Vcl.StdCtrls"].TComboBox.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.cbxLPSortBy.FName = "cbxLPSortBy";
    $mod.Place(pas.PAT_u.frmMain.cbxLPSortBy.H,pas.PAT_u.frmMain.pnlLPSpecifications.H,'{"x": 8, "y": 39, "w": 201, "h": 27, "hint": "Choose category to sort list by", "showHint": true, "items": ["Popularity", "Recently added", "Product Name", "Product Price", "Delivery time (Hours)"], "' + 'textValue": "<Sort By>"}');
    pas.PAT_u.frmMain.btnLPFirst = pas["Vcl.StdCtrls"].TButton.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.btnLPFirst.FName = "btnLPFirst";
    $mod.Place(pas.PAT_u.frmMain.btnLPFirst.H,pas.PAT_u.frmMain.tsListProducts.H,'{"x": 576, "y": 185, "w": 41, "h": 25, "text": "|<", "fontPx": 19, "fontName": "Roboto", "fontColor": 0, "bold": true, "underline": false}');
    pas.PAT_u.frmMain.btnLPFirst.OnClick = rtl.createCallback(pas.PAT_u.frmMain,"btnLPFirstClick");
    pas.PAT_u.frmMain.btnLPPrior = pas["Vcl.StdCtrls"].TButton.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.btnLPPrior.FName = "btnLPPrior";
    $mod.Place(pas.PAT_u.frmMain.btnLPPrior.H,pas.PAT_u.frmMain.tsListProducts.H,'{"x": 623, "y": 185, "w": 41, "h": 25, "text": "<", "fontPx": 24, "fontName": "Roboto", "fontColor": 0, "bold": true, "underline": false}');
    pas.PAT_u.frmMain.btnLPPrior.OnClick = rtl.createCallback(pas.PAT_u.frmMain,"btnLPPriorClick");
    pas.PAT_u.frmMain.btnLPNext = pas["Vcl.StdCtrls"].TButton.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.btnLPNext.FName = "btnLPNext";
    $mod.Place(pas.PAT_u.frmMain.btnLPNext.H,pas.PAT_u.frmMain.tsListProducts.H,'{"x": 670, "y": 185, "w": 41, "h": 25, "text": ">", "fontPx": 24, "fontName": "Roboto", "fontColor": 0, "bold": true, "underline": false}');
    pas.PAT_u.frmMain.btnLPNext.OnClick = rtl.createCallback(pas.PAT_u.frmMain,"btnLPNextClick");
    pas.PAT_u.frmMain.btnLPLast = pas["Vcl.StdCtrls"].TButton.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.btnLPLast.FName = "btnLPLast";
    $mod.Place(pas.PAT_u.frmMain.btnLPLast.H,pas.PAT_u.frmMain.tsListProducts.H,'{"x": 717, "y": 185, "w": 41, "h": 25, "text": ">|", "fontPx": 19, "fontName": "Roboto", "fontColor": 0, "bold": true, "underline": false}');
    pas.PAT_u.frmMain.btnLPLast.OnClick = rtl.createCallback(pas.PAT_u.frmMain,"btnLPLastClick");
    pas.PAT_u.frmMain.btnLPAddToStore = pas["Vcl.StdCtrls"].TButton.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.btnLPAddToStore.FName = "btnLPAddToStore";
    $mod.Place(pas.PAT_u.frmMain.btnLPAddToStore.H,pas.PAT_u.frmMain.tsListProducts.H,'{"x": 670, "y": 3, "w": 124, "h": 52, "hint": "Add Product to store", "wrap": true, "text": "Add Product to Store", "fontPx": 19, "fontName": "Roboto", "fontColor": 0, "bold": true, "underline": false' + "}");
    pas.PAT_u.frmMain.btnLPAddToStore.OnClick = rtl.createCallback(pas.PAT_u.frmMain,"btnLPAddToStoreClick");
    pas.PAT_u.frmMain.pnlLPPriceRange = pas["Vcl.ExtCtrls"].TPanel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.pnlLPPriceRange.FName = "pnlLPPriceRange";
    $mod.Place(pas.PAT_u.frmMain.pnlLPPriceRange.H,pas.PAT_u.frmMain.tsListProducts.H,'{"x": 560, "y": 368, "w": 220, "h": 73, "visible": false, "color": 65408}');
    pas.PAT_u.frmMain.lblVPMorethan = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.lblVPMorethan.FName = "lblVPMorethan";
    $mod.Place(pas.PAT_u.frmMain.lblVPMorethan.H,pas.PAT_u.frmMain.pnlLPPriceRange.H,'{"x": 8, "y": 11, "w": 117, "h": 19, "text": "Price more than:", "fontPx": 16, "fontName": "Roboto", "fontColor": 16384, "bold": false, "underline": false}');
    pas.PAT_u.frmMain.lblVPLessThan = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.lblVPLessThan.FName = "lblVPLessThan";
    $mod.Place(pas.PAT_u.frmMain.lblVPLessThan.H,pas.PAT_u.frmMain.pnlLPPriceRange.H,'{"x": 16, "y": 46, "w": 108, "h": 19, "text": "Price less than:", "color": 16384, "fontPx": 16, "fontName": "Roboto", "fontColor": 16384, "bold": false, "underline": false}');
    pas.PAT_u.frmMain.sedLPLessThan = pas["Vcl.Samples.Spin"].TSpinEdit.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.sedLPLessThan.FName = "sedLPLessThan";
    $mod.Place(pas.PAT_u.frmMain.sedLPLessThan.H,pas.PAT_u.frmMain.pnlLPPriceRange.H,'{"x": 130, "y": 41, "w": 87, "h": 29, "hint": "Maximum Price of Product", "value": 0}');
    pas.PAT_u.frmMain.sedLPMoreThan = pas["Vcl.Samples.Spin"].TSpinEdit.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.sedLPMoreThan.FName = "sedLPMoreThan";
    $mod.Place(pas.PAT_u.frmMain.sedLPMoreThan.H,pas.PAT_u.frmMain.pnlLPPriceRange.H,'{"x": 131, "y": 6, "w": 87, "h": 29, "hint": "Minimum Price of Product", "min": 0, "max": 100000, "value": 0}');
    pas.PAT_u.frmMain.tsShop = pas["Vcl.ComCtrls"].TTabSheet.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.tsShop.FName = "tsShop";
    $mod.Place(pas.PAT_u.frmMain.tsShop.H,pas.PAT_u.frmMain.pcMain.H,'{"x": 4, "y": 24, "w": 905, "h": 562}');
    pas.PAT_u.frmMain.tsShop.OnExit = rtl.createCallback(pas.PAT_u.frmMain,"tsShopExit");
    pas.PAT_u.frmMain.imgSBg = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.imgSBg.FName = "imgSBg";
    $mod.Place(pas.PAT_u.frmMain.imgSBg.H,pas.PAT_u.frmMain.tsShop.H,'{"x": 0, "y": 0, "w": 804, "h": 556, "pic": "dfm_frmmain_imgsbg", "stretch": true}');
    pas.PAT_u.frmMain.lblSShop = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.lblSShop.FName = "lblSShop";
    $mod.Place(pas.PAT_u.frmMain.lblSShop.H,pas.PAT_u.frmMain.tsShop.H,'{"x": 352, "y": 19, "w": 85, "h": 38, "text": "SHOP", "fontPx": 32, "fontName": "Roboto", "fontColor": 32768, "bold": true, "underline": false}');
    pas.PAT_u.frmMain.imgSBack = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.imgSBack.FName = "imgSBack";
    $mod.Place(pas.PAT_u.frmMain.imgSBack.H,pas.PAT_u.frmMain.tsShop.H,'{"x": 3, "y": 3, "w": 110, "h": 36, "pic": "dfm_frmmain_imgsback", "stretch": true, "proportional": true}');
    pas.PAT_u.frmMain.imgSBack.OnClick = rtl.createCallback(pas.PAT_u.frmMain,"imgSBackClick");
    pas.PAT_u.frmMain.lblSAdmin = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.lblSAdmin.FName = "lblSAdmin";
    $mod.Place(pas.PAT_u.frmMain.lblSAdmin.H,pas.PAT_u.frmMain.tsShop.H,'{"x": 3, "y": 239, "w": 189, "h": 19, "text": "Admin-Reviewed Prodcuts", "fontPx": 16, "fontName": "Roboto", "fontColor": 0, "bold": true, "underline": false}');
    pas.PAT_u.frmMain.lblSRecent = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.lblSRecent.FName = "lblSRecent";
    $mod.Place(pas.PAT_u.frmMain.lblSRecent.H,pas.PAT_u.frmMain.tsShop.H,'{"x": 3, "y": 90, "w": 109, "h": 19, "text": "Recently added", "fontPx": 16, "fontName": "Roboto", "fontColor": 0, "bold": true, "underline": false}');
    pas.PAT_u.frmMain.lblSDeliveries = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.lblSDeliveries.FName = "lblSDeliveries";
    $mod.Place(pas.PAT_u.frmMain.lblSDeliveries.H,pas.PAT_u.frmMain.tsShop.H,'{"x": 3, "y": 378, "w": 112, "h": 19, "text": "Quick deliveries", "fontPx": 16, "fontName": "Roboto", "fontColor": 0, "bold": true, "underline": false}');
    pas.PAT_u.frmMain.lblSRViewall = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.lblSRViewall.FName = "lblSRViewall";
    $mod.Place(pas.PAT_u.frmMain.lblSRViewall.H,pas.PAT_u.frmMain.tsShop.H,'{"x": 728, "y": 87, "w": 55, "h": 19, "text": "View all", "fontPx": 16, "fontName": "Roboto", "fontColor": 16711680, "bold": false, "underline": false}');
    pas.PAT_u.frmMain.lblSRViewall.OnClick = rtl.createCallback(pas.PAT_u.frmMain,"lblSRViewallClick");
    pas.PAT_u.frmMain.lblSRViewall.OnMouseLeave = rtl.createCallback(pas.PAT_u.frmMain,"lblSRViewallMouseLeave");
    pas.PAT_u.frmMain.lblSRViewall.OnMouseEnter = rtl.createCallback(pas.PAT_u.frmMain,"lblSRViewallMouseEnter");
    pas.PAT_u.frmMain.lblSAViewall = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.lblSAViewall.FName = "lblSAViewall";
    $mod.Place(pas.PAT_u.frmMain.lblSAViewall.H,pas.PAT_u.frmMain.tsShop.H,'{"x": 728, "y": 233, "w": 55, "h": 19, "text": "View all", "fontPx": 16, "fontName": "Roboto", "fontColor": 16711680, "bold": false, "underline": false}');
    pas.PAT_u.frmMain.lblSAViewall.OnClick = rtl.createCallback(pas.PAT_u.frmMain,"lblSAViewallClick");
    pas.PAT_u.frmMain.lblSAViewall.OnMouseLeave = rtl.createCallback(pas.PAT_u.frmMain,"lblSRViewallMouseLeave");
    pas.PAT_u.frmMain.lblSAViewall.OnMouseEnter = rtl.createCallback(pas.PAT_u.frmMain,"lblSRViewallMouseEnter");
    pas.PAT_u.frmMain.lblSDViewall = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.lblSDViewall.FName = "lblSDViewall";
    $mod.Place(pas.PAT_u.frmMain.lblSDViewall.H,pas.PAT_u.frmMain.tsShop.H,'{"x": 728, "y": 375, "w": 55, "h": 19, "text": "View all", "color": 16711680, "fontPx": 16, "fontName": "Roboto", "fontColor": 16711680, "bold": false, "underline": false}');
    pas.PAT_u.frmMain.lblSDViewall.OnClick = rtl.createCallback(pas.PAT_u.frmMain,"lblSDViewallClick");
    pas.PAT_u.frmMain.lblSDViewall.OnMouseLeave = rtl.createCallback(pas.PAT_u.frmMain,"lblSRViewallMouseLeave");
    pas.PAT_u.frmMain.lblSDViewall.OnMouseEnter = rtl.createCallback(pas.PAT_u.frmMain,"lblSRViewallMouseEnter");
    pas.PAT_u.frmMain.pnlSRecent = pas["Vcl.ExtCtrls"].TPanel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.pnlSRecent.FName = "pnlSRecent";
    $mod.Place(pas.PAT_u.frmMain.pnlSRecent.H,pas.PAT_u.frmMain.tsShop.H,'{"x": 0, "y": 112, "w": 793, "h": 97}');
    pas.PAT_u.frmMain.img1 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.img1.FName = "img1";
    $mod.Place(pas.PAT_u.frmMain.img1.H,pas.PAT_u.frmMain.pnlSRecent.H,'{"x": 0, "y": 0, "w": 793, "h": 97, "pic": "dfm_frmmain_img1", "stretch": true, "proportional": true}');
    pas.PAT_u.frmMain.imgSRLogo1 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.imgSRLogo1.FName = "imgSRLogo1";
    $mod.Place(pas.PAT_u.frmMain.imgSRLogo1.H,pas.PAT_u.frmMain.pnlSRecent.H,'{"x": 53, "y": 3, "w": 133, "h": 51, "stretch": true, "proportional": true, "center": true, "hint": "Product\\u0027s logo", "showHint": true}');
    pas.PAT_u.frmMain.lblSRPrice1 = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.lblSRPrice1.FName = "lblSRPrice1";
    $mod.Place(pas.PAT_u.frmMain.lblSRPrice1.H,pas.PAT_u.frmMain.pnlSRecent.H,'{"x": 53, "y": 56, "w": 137, "h": 19, "hint": "Price of Product", "autosize": false, "text": "<Price>", "color": 32768, "fontPx": 16, "fontName": "Roboto", "fontColor": 0, "bold": true, "underline": f' + 'alse, "center": true}');
    pas.PAT_u.frmMain.imgSRLogo2 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.imgSRLogo2.FName = "imgSRLogo2";
    $mod.Place(pas.PAT_u.frmMain.imgSRLogo2.H,pas.PAT_u.frmMain.pnlSRecent.H,'{"x": 229, "y": 3, "w": 133, "h": 51, "stretch": true, "proportional": true, "center": true, "hint": "Product\\u0027s logo", "showHint": true}');
    pas.PAT_u.frmMain.lblSRPrice2 = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.lblSRPrice2.FName = "lblSRPrice2";
    $mod.Place(pas.PAT_u.frmMain.lblSRPrice2.H,pas.PAT_u.frmMain.pnlSRecent.H,'{"x": 229, "y": 56, "w": 137, "h": 19, "hint": "Price of Product", "autosize": false, "text": "<Price>", "fontPx": 16, "fontName": "Roboto", "fontColor": 0, "bold": true, "underline": false, "center":' + " true}");
    pas.PAT_u.frmMain.imgSRLogo3 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.imgSRLogo3.FName = "imgSRLogo3";
    $mod.Place(pas.PAT_u.frmMain.imgSRLogo3.H,pas.PAT_u.frmMain.pnlSRecent.H,'{"x": 421, "y": 3, "w": 133, "h": 51, "stretch": true, "proportional": true, "center": true, "hint": "Product\\u0027s logo", "showHint": true}');
    pas.PAT_u.frmMain.lblSRPrice3 = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.lblSRPrice3.FName = "lblSRPrice3";
    $mod.Place(pas.PAT_u.frmMain.lblSRPrice3.H,pas.PAT_u.frmMain.pnlSRecent.H,'{"x": 421, "y": 56, "w": 137, "h": 19, "hint": "Price of Product", "autosize": false, "text": "<Price>", "fontPx": 16, "fontName": "Roboto", "fontColor": 0, "bold": true, "underline": false, "center":' + " true}");
    pas.PAT_u.frmMain.imgSRLogo4 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.imgSRLogo4.FName = "imgSRLogo4";
    $mod.Place(pas.PAT_u.frmMain.imgSRLogo4.H,pas.PAT_u.frmMain.pnlSRecent.H,'{"x": 605, "y": 3, "w": 133, "h": 51, "stretch": true, "proportional": true, "center": true, "hint": "Product\\u0027s logo", "showHint": true}');
    pas.PAT_u.frmMain.lblSRPrice4 = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.lblSRPrice4.FName = "lblSRPrice4";
    $mod.Place(pas.PAT_u.frmMain.lblSRPrice4.H,pas.PAT_u.frmMain.pnlSRecent.H,'{"x": 605, "y": 56, "w": 137, "h": 19, "hint": "Price of Product", "autosize": false, "text": "<Price>", "fontPx": 16, "fontName": "Roboto", "fontColor": 0, "bold": true, "underline": false, "center":' + " true}");
    pas.PAT_u.frmMain.btnSRecentNext = pas["Vcl.StdCtrls"].TButton.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.btnSRecentNext.FName = "btnSRecentNext";
    $mod.Place(pas.PAT_u.frmMain.btnSRecentNext.H,pas.PAT_u.frmMain.pnlSRecent.H,'{"x": 760, "y": 0, "w": 29, "h": 96, "hint": "Next product", "wrap": true, "text": ">", "fontPx": 48, "fontName": "Roboto", "fontColor": 0, "bold": true, "underline": false}');
    pas.PAT_u.frmMain.btnSRecentNext.OnClick = rtl.createCallback(pas.PAT_u.frmMain,"btnSRecentNextClick");
    pas.PAT_u.frmMain.btnSRecentPrevious = pas["Vcl.StdCtrls"].TButton.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.btnSRecentPrevious.FName = "btnSRecentPrevious";
    $mod.Place(pas.PAT_u.frmMain.btnSRecentPrevious.H,pas.PAT_u.frmMain.pnlSRecent.H,'{"x": 5, "y": 0, "w": 29, "h": 96, "hint": "Previous Product", "wrap": true, "text": "<", "fontPx": 48, "fontName": "Roboto", "fontColor": 0, "bold": true, "underline": false}');
    pas.PAT_u.frmMain.btnSRecentPrevious.OnClick = rtl.createCallback(pas.PAT_u.frmMain,"btnSRecentPreviousClick");
    pas.PAT_u.frmMain.btnSRView1 = pas["Vcl.StdCtrls"].TButton.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.btnSRView1.FName = "btnSRView1";
    $mod.Place(pas.PAT_u.frmMain.btnSRView1.H,pas.PAT_u.frmMain.pnlSRecent.H,'{"x": 53, "y": 75, "w": 137, "h": 18, "hint": "View Product", "text": "View Product", "fontPx": 13, "fontName": "Roboto", "fontColor": 0, "bold": false, "underline": false}');
    pas.PAT_u.frmMain.btnSRView1.OnClick = rtl.createCallback(pas.PAT_u.frmMain,"btnSRView1Click");
    pas.PAT_u.frmMain.btnSRWishlist1 = pas["Vcl.StdCtrls"].TButton.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.btnSRWishlist1.FName = "btnSRWishlist1";
    $mod.Place(pas.PAT_u.frmMain.btnSRWishlist1.H,pas.PAT_u.frmMain.pnlSRecent.H,'{"x": 135, "y": 3, "w": 57, "h": 17, "wrap": true, "text": "+ Wishlist", "fontPx": 10, "fontName": "Roboto", "fontColor": 0, "bold": false, "underline": false}');
    pas.PAT_u.frmMain.btnSRWishlist1.OnClick = rtl.createCallback(pas.PAT_u.frmMain,"btnSRWishlist1Click");
    pas.PAT_u.frmMain.btnSRView2 = pas["Vcl.StdCtrls"].TButton.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.btnSRView2.FName = "btnSRView2";
    $mod.Place(pas.PAT_u.frmMain.btnSRView2.H,pas.PAT_u.frmMain.pnlSRecent.H,'{"x": 229, "y": 75, "w": 137, "h": 18, "hint": "View Product", "text": "View Product", "fontPx": 13, "fontName": "Roboto", "fontColor": 0, "bold": false, "underline": false}');
    pas.PAT_u.frmMain.btnSRView2.OnClick = rtl.createCallback(pas.PAT_u.frmMain,"btnSRView2Click");
    pas.PAT_u.frmMain.btnSRWishlist2 = pas["Vcl.StdCtrls"].TButton.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.btnSRWishlist2.FName = "btnSRWishlist2";
    $mod.Place(pas.PAT_u.frmMain.btnSRWishlist2.H,pas.PAT_u.frmMain.pnlSRecent.H,'{"x": 309, "y": 0, "w": 57, "h": 17, "wrap": true, "text": "+ Wishlist", "fontPx": 10, "fontName": "Roboto", "fontColor": 0, "bold": false, "underline": false}');
    pas.PAT_u.frmMain.btnSRWishlist2.OnClick = rtl.createCallback(pas.PAT_u.frmMain,"btnSRWishlist2Click");
    pas.PAT_u.frmMain.btnSRView3 = pas["Vcl.StdCtrls"].TButton.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.btnSRView3.FName = "btnSRView3";
    $mod.Place(pas.PAT_u.frmMain.btnSRView3.H,pas.PAT_u.frmMain.pnlSRecent.H,'{"x": 421, "y": 75, "w": 137, "h": 18, "hint": "View Product", "text": "View Product", "fontPx": 13, "fontName": "Roboto", "fontColor": 0, "bold": false, "underline": false}');
    pas.PAT_u.frmMain.btnSRView3.OnClick = rtl.createCallback(pas.PAT_u.frmMain,"btnSRView3Click");
    pas.PAT_u.frmMain.btnSRWishlist3 = pas["Vcl.StdCtrls"].TButton.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.btnSRWishlist3.FName = "btnSRWishlist3";
    $mod.Place(pas.PAT_u.frmMain.btnSRWishlist3.H,pas.PAT_u.frmMain.pnlSRecent.H,'{"x": 501, "y": 0, "w": 57, "h": 17, "wrap": true, "text": "+ Wishlist", "fontPx": 10, "fontName": "Roboto", "fontColor": 0, "bold": false, "underline": false}');
    pas.PAT_u.frmMain.btnSRWishlist3.OnClick = rtl.createCallback(pas.PAT_u.frmMain,"btnSRWishlist3Click");
    pas.PAT_u.frmMain.btnSRView4 = pas["Vcl.StdCtrls"].TButton.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.btnSRView4.FName = "btnSRView4";
    $mod.Place(pas.PAT_u.frmMain.btnSRView4.H,pas.PAT_u.frmMain.pnlSRecent.H,'{"x": 605, "y": 75, "w": 137, "h": 18, "hint": "View Product", "text": "View Product", "fontPx": 13, "fontName": "Roboto", "fontColor": 0, "bold": false, "underline": false}');
    pas.PAT_u.frmMain.btnSRView4.OnClick = rtl.createCallback(pas.PAT_u.frmMain,"btnSRView4Click");
    pas.PAT_u.frmMain.btnSRWishlist4 = pas["Vcl.StdCtrls"].TButton.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.btnSRWishlist4.FName = "btnSRWishlist4";
    $mod.Place(pas.PAT_u.frmMain.btnSRWishlist4.H,pas.PAT_u.frmMain.pnlSRecent.H,'{"x": 685, "y": 0, "w": 57, "h": 17, "wrap": true, "text": "+ Wishlist", "fontPx": 10, "fontName": "Roboto", "fontColor": 0, "bold": false, "underline": false}');
    pas.PAT_u.frmMain.btnSRWishlist4.OnClick = rtl.createCallback(pas.PAT_u.frmMain,"btnSRWishlist4Click");
    pas.PAT_u.frmMain.btnSAllProducts = pas["Vcl.StdCtrls"].TButton.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.btnSAllProducts.FName = "btnSAllProducts";
    $mod.Place(pas.PAT_u.frmMain.btnSAllProducts.H,pas.PAT_u.frmMain.tsShop.H,'{"x": 296, "y": 55, "w": 195, "h": 34, "hint": "Allows you to view and sort all the products according to your own criteria", "showHint": true, "text": "Show all Products", "fontPx": 21, "fontName": "' + 'Roboto", "fontColor": 0, "bold": true, "underline": false}');
    pas.PAT_u.frmMain.btnSAllProducts.OnClick = rtl.createCallback(pas.PAT_u.frmMain,"btnSAllProductsClick");
    pas.PAT_u.frmMain.btnSAddToStore = pas["Vcl.StdCtrls"].TButton.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.btnSAddToStore.FName = "btnSAddToStore";
    $mod.Place(pas.PAT_u.frmMain.btnSAddToStore.H,pas.PAT_u.frmMain.tsShop.H,'{"x": 645, "y": 3, "w": 124, "h": 52, "hint": "Add your own product to the store", "wrap": true, "text": "Add Product to Store", "fontPx": 19, "fontName": "Roboto", "fontColor": 0, "bold": true, "unde' + 'rline": false}');
    pas.PAT_u.frmMain.btnSAddToStore.OnClick = rtl.createCallback(pas.PAT_u.frmMain,"btnSAddToStoreClick");
    pas.PAT_u.frmMain.pnlSAdmin = pas["Vcl.ExtCtrls"].TPanel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.pnlSAdmin.FName = "pnlSAdmin";
    $mod.Place(pas.PAT_u.frmMain.pnlSAdmin.H,pas.PAT_u.frmMain.tsShop.H,'{"x": 0, "y": 258, "w": 793, "h": 97, "color": 16777215}');
    pas.PAT_u.frmMain.img2 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.img2.FName = "img2";
    $mod.Place(pas.PAT_u.frmMain.img2.H,pas.PAT_u.frmMain.pnlSAdmin.H,'{"x": 0, "y": 0, "w": 793, "h": 97, "pic": "dfm_frmmain_img2", "stretch": true, "proportional": true}');
    pas.PAT_u.frmMain.imgSALogo1 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.imgSALogo1.FName = "imgSALogo1";
    $mod.Place(pas.PAT_u.frmMain.imgSALogo1.H,pas.PAT_u.frmMain.pnlSAdmin.H,'{"x": 53, "y": 3, "w": 133, "h": 51, "stretch": true, "proportional": true, "center": true, "hint": "Product\\u0027s logo", "showHint": true}');
    pas.PAT_u.frmMain.lblSAPrice1 = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.lblSAPrice1.FName = "lblSAPrice1";
    $mod.Place(pas.PAT_u.frmMain.lblSAPrice1.H,pas.PAT_u.frmMain.pnlSAdmin.H,'{"x": 53, "y": 56, "w": 137, "h": 19, "hint": "Price of Product", "autosize": false, "text": "<Price>", "fontPx": 16, "fontName": "Roboto", "fontColor": 0, "bold": true, "underline": false, "center": ' + "true}");
    pas.PAT_u.frmMain.imgSALogo2 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.imgSALogo2.FName = "imgSALogo2";
    $mod.Place(pas.PAT_u.frmMain.imgSALogo2.H,pas.PAT_u.frmMain.pnlSAdmin.H,'{"x": 229, "y": 3, "w": 133, "h": 51, "stretch": true, "proportional": true, "center": true, "hint": "Product\\u0027s logo", "showHint": true}');
    pas.PAT_u.frmMain.lblSAPrice2 = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.lblSAPrice2.FName = "lblSAPrice2";
    $mod.Place(pas.PAT_u.frmMain.lblSAPrice2.H,pas.PAT_u.frmMain.pnlSAdmin.H,'{"x": 229, "y": 56, "w": 137, "h": 19, "hint": "Price of Product", "autosize": false, "text": "<Price>", "fontPx": 16, "fontName": "Roboto", "fontColor": 0, "bold": true, "underline": false, "center":' + " true}");
    pas.PAT_u.frmMain.imgSALogo3 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.imgSALogo3.FName = "imgSALogo3";
    $mod.Place(pas.PAT_u.frmMain.imgSALogo3.H,pas.PAT_u.frmMain.pnlSAdmin.H,'{"x": 421, "y": 3, "w": 133, "h": 51, "stretch": true, "proportional": true, "center": true, "hint": "Product\\u0027s logo", "showHint": true}');
    pas.PAT_u.frmMain.lblSAPrice3 = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.lblSAPrice3.FName = "lblSAPrice3";
    $mod.Place(pas.PAT_u.frmMain.lblSAPrice3.H,pas.PAT_u.frmMain.pnlSAdmin.H,'{"x": 421, "y": 56, "w": 137, "h": 19, "hint": "Price of Product", "autosize": false, "text": "<Price>", "fontPx": 16, "fontName": "Roboto", "fontColor": 0, "bold": true, "underline": false, "center":' + " true}");
    pas.PAT_u.frmMain.imgSALogo4 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.imgSALogo4.FName = "imgSALogo4";
    $mod.Place(pas.PAT_u.frmMain.imgSALogo4.H,pas.PAT_u.frmMain.pnlSAdmin.H,'{"x": 605, "y": 3, "w": 133, "h": 51, "stretch": true, "proportional": true, "center": true, "hint": "Product\\u0027s logo", "showHint": true}');
    pas.PAT_u.frmMain.lblSAPrice4 = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.lblSAPrice4.FName = "lblSAPrice4";
    $mod.Place(pas.PAT_u.frmMain.lblSAPrice4.H,pas.PAT_u.frmMain.pnlSAdmin.H,'{"x": 605, "y": 56, "w": 137, "h": 19, "hint": "Price of Product", "autosize": false, "text": "<Price>", "fontPx": 16, "fontName": "Roboto", "fontColor": 0, "bold": true, "underline": false, "center":' + " true}");
    pas.PAT_u.frmMain.btnSAdminNext = pas["Vcl.StdCtrls"].TButton.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.btnSAdminNext.FName = "btnSAdminNext";
    $mod.Place(pas.PAT_u.frmMain.btnSAdminNext.H,pas.PAT_u.frmMain.pnlSAdmin.H,'{"x": 760, "y": 0, "w": 29, "h": 96, "hint": "Next product", "wrap": true, "text": ">", "fontPx": 48, "fontName": "Roboto", "fontColor": 0, "bold": true, "underline": false}');
    pas.PAT_u.frmMain.btnSAdminNext.OnClick = rtl.createCallback(pas.PAT_u.frmMain,"btnSAdminNextClick");
    pas.PAT_u.frmMain.btnSAdminPrevious = pas["Vcl.StdCtrls"].TButton.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.btnSAdminPrevious.FName = "btnSAdminPrevious";
    $mod.Place(pas.PAT_u.frmMain.btnSAdminPrevious.H,pas.PAT_u.frmMain.pnlSAdmin.H,'{"x": 5, "y": 0, "w": 29, "h": 96, "hint": "Previous Product", "wrap": true, "text": "<", "fontPx": 48, "fontName": "Roboto", "fontColor": 0, "bold": true, "underline": false}');
    pas.PAT_u.frmMain.btnSAdminPrevious.OnClick = rtl.createCallback(pas.PAT_u.frmMain,"btnSAdminPreviousClick");
    pas.PAT_u.frmMain.btnSAView1 = pas["Vcl.StdCtrls"].TButton.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.btnSAView1.FName = "btnSAView1";
    $mod.Place(pas.PAT_u.frmMain.btnSAView1.H,pas.PAT_u.frmMain.pnlSAdmin.H,'{"x": 53, "y": 75, "w": 137, "h": 18, "hint": "View Product", "text": "View Product", "fontPx": 13, "fontName": "Roboto", "fontColor": 0, "bold": false, "underline": false}');
    pas.PAT_u.frmMain.btnSAView1.OnClick = rtl.createCallback(pas.PAT_u.frmMain,"btnSAView1Click");
    pas.PAT_u.frmMain.btnSAWishlist1 = pas["Vcl.StdCtrls"].TButton.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.btnSAWishlist1.FName = "btnSAWishlist1";
    $mod.Place(pas.PAT_u.frmMain.btnSAWishlist1.H,pas.PAT_u.frmMain.pnlSAdmin.H,'{"x": 133, "y": 0, "w": 57, "h": 17, "wrap": true, "text": "+ Wishlist", "fontPx": 10, "fontName": "Roboto", "fontColor": 0, "bold": false, "underline": false}');
    pas.PAT_u.frmMain.btnSAWishlist1.OnClick = rtl.createCallback(pas.PAT_u.frmMain,"btnSAWishlist1Click");
    pas.PAT_u.frmMain.btnSAView2 = pas["Vcl.StdCtrls"].TButton.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.btnSAView2.FName = "btnSAView2";
    $mod.Place(pas.PAT_u.frmMain.btnSAView2.H,pas.PAT_u.frmMain.pnlSAdmin.H,'{"x": 229, "y": 75, "w": 137, "h": 18, "hint": "View Product", "text": "View Product", "fontPx": 13, "fontName": "Roboto", "fontColor": 0, "bold": false, "underline": false}');
    pas.PAT_u.frmMain.btnSAView2.OnClick = rtl.createCallback(pas.PAT_u.frmMain,"btnSAView2Click");
    pas.PAT_u.frmMain.btnSAWishlist2 = pas["Vcl.StdCtrls"].TButton.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.btnSAWishlist2.FName = "btnSAWishlist2";
    $mod.Place(pas.PAT_u.frmMain.btnSAWishlist2.H,pas.PAT_u.frmMain.pnlSAdmin.H,'{"x": 309, "y": 0, "w": 57, "h": 17, "wrap": true, "text": "+ Wishlist", "fontPx": 10, "fontName": "Roboto", "fontColor": 0, "bold": false, "underline": false}');
    pas.PAT_u.frmMain.btnSAWishlist2.OnClick = rtl.createCallback(pas.PAT_u.frmMain,"btnSAWishlist2Click");
    pas.PAT_u.frmMain.btnSAView3 = pas["Vcl.StdCtrls"].TButton.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.btnSAView3.FName = "btnSAView3";
    $mod.Place(pas.PAT_u.frmMain.btnSAView3.H,pas.PAT_u.frmMain.pnlSAdmin.H,'{"x": 421, "y": 75, "w": 137, "h": 18, "hint": "View Product", "text": "View Product", "fontPx": 13, "fontName": "Roboto", "fontColor": 0, "bold": false, "underline": false}');
    pas.PAT_u.frmMain.btnSAView3.OnClick = rtl.createCallback(pas.PAT_u.frmMain,"btnSAView3Click");
    pas.PAT_u.frmMain.btnSAWishlist3 = pas["Vcl.StdCtrls"].TButton.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.btnSAWishlist3.FName = "btnSAWishlist3";
    $mod.Place(pas.PAT_u.frmMain.btnSAWishlist3.H,pas.PAT_u.frmMain.pnlSAdmin.H,'{"x": 501, "y": 0, "w": 57, "h": 17, "wrap": true, "text": "+ Wishlist", "fontPx": 10, "fontName": "Roboto", "fontColor": 0, "bold": false, "underline": false}');
    pas.PAT_u.frmMain.btnSAWishlist3.OnClick = rtl.createCallback(pas.PAT_u.frmMain,"btnSAWishlist3Click");
    pas.PAT_u.frmMain.btnSAView4 = pas["Vcl.StdCtrls"].TButton.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.btnSAView4.FName = "btnSAView4";
    $mod.Place(pas.PAT_u.frmMain.btnSAView4.H,pas.PAT_u.frmMain.pnlSAdmin.H,'{"x": 605, "y": 75, "w": 137, "h": 18, "hint": "View Product", "text": "View Product", "fontPx": 13, "fontName": "Roboto", "fontColor": 0, "bold": false, "underline": false}');
    pas.PAT_u.frmMain.btnSAView4.OnClick = rtl.createCallback(pas.PAT_u.frmMain,"btnSAView4Click");
    pas.PAT_u.frmMain.btnSAWishlist4 = pas["Vcl.StdCtrls"].TButton.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.btnSAWishlist4.FName = "btnSAWishlist4";
    $mod.Place(pas.PAT_u.frmMain.btnSAWishlist4.H,pas.PAT_u.frmMain.pnlSAdmin.H,'{"x": 685, "y": 0, "w": 57, "h": 17, "wrap": true, "text": "+ Wishlist", "fontPx": 10, "fontName": "Roboto", "fontColor": 0, "bold": false, "underline": false}');
    pas.PAT_u.frmMain.btnSAWishlist4.OnClick = rtl.createCallback(pas.PAT_u.frmMain,"btnSAWishlist4Click");
    pas.PAT_u.frmMain.pnlSDeliveries = pas["Vcl.ExtCtrls"].TPanel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.pnlSDeliveries.FName = "pnlSDeliveries";
    $mod.Place(pas.PAT_u.frmMain.pnlSDeliveries.H,pas.PAT_u.frmMain.tsShop.H,'{"x": 0, "y": 400, "w": 793, "h": 97, "color": 16777215}');
    pas.PAT_u.frmMain.imgSALogo5 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.imgSALogo5.FName = "imgSALogo5";
    $mod.Place(pas.PAT_u.frmMain.imgSALogo5.H,pas.PAT_u.frmMain.pnlSDeliveries.H,'{"x": 0, "y": 0, "w": 793, "h": 97, "pic": "dfm_frmmain_imgsalogo5", "stretch": true, "proportional": true}');
    pas.PAT_u.frmMain.imgSDLogo1 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.imgSDLogo1.FName = "imgSDLogo1";
    $mod.Place(pas.PAT_u.frmMain.imgSDLogo1.H,pas.PAT_u.frmMain.pnlSDeliveries.H,'{"x": 53, "y": 3, "w": 133, "h": 51, "stretch": true, "proportional": true, "center": true, "hint": "Product\\u0027s logo", "showHint": true}');
    pas.PAT_u.frmMain.lblSDPrice1 = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.lblSDPrice1.FName = "lblSDPrice1";
    $mod.Place(pas.PAT_u.frmMain.lblSDPrice1.H,pas.PAT_u.frmMain.pnlSDeliveries.H,'{"x": 53, "y": 56, "w": 137, "h": 19, "hint": "Price of Product", "autosize": false, "text": "<Price>", "fontPx": 16, "fontName": "Roboto", "fontColor": 0, "bold": true, "underline": false, "center": ' + "true}");
    pas.PAT_u.frmMain.imgSDLogo2 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.imgSDLogo2.FName = "imgSDLogo2";
    $mod.Place(pas.PAT_u.frmMain.imgSDLogo2.H,pas.PAT_u.frmMain.pnlSDeliveries.H,'{"x": 229, "y": 3, "w": 133, "h": 51, "stretch": true, "proportional": true, "center": true, "hint": "Product\\u0027s logo", "showHint": true}');
    pas.PAT_u.frmMain.lblSDPrice2 = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.lblSDPrice2.FName = "lblSDPrice2";
    $mod.Place(pas.PAT_u.frmMain.lblSDPrice2.H,pas.PAT_u.frmMain.pnlSDeliveries.H,'{"x": 225, "y": 56, "w": 137, "h": 19, "hint": "Price of Product", "autosize": false, "text": "<Price>", "fontPx": 16, "fontName": "Roboto", "fontColor": 0, "bold": true, "underline": false, "center":' + " true}");
    pas.PAT_u.frmMain.imgSDLogo3 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.imgSDLogo3.FName = "imgSDLogo3";
    $mod.Place(pas.PAT_u.frmMain.imgSDLogo3.H,pas.PAT_u.frmMain.pnlSDeliveries.H,'{"x": 421, "y": 3, "w": 133, "h": 51, "stretch": true, "proportional": true, "center": true, "hint": "Product\\u0027s logo", "showHint": true}');
    pas.PAT_u.frmMain.lblSDPrice3 = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.lblSDPrice3.FName = "lblSDPrice3";
    $mod.Place(pas.PAT_u.frmMain.lblSDPrice3.H,pas.PAT_u.frmMain.pnlSDeliveries.H,'{"x": 421, "y": 56, "w": 137, "h": 19, "hint": "Price of Product", "autosize": false, "text": "<Price>", "fontPx": 16, "fontName": "Roboto", "fontColor": 0, "bold": true, "underline": false, "center":' + " true}");
    pas.PAT_u.frmMain.imgSDLogo4 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.imgSDLogo4.FName = "imgSDLogo4";
    $mod.Place(pas.PAT_u.frmMain.imgSDLogo4.H,pas.PAT_u.frmMain.pnlSDeliveries.H,'{"x": 605, "y": 3, "w": 133, "h": 51, "stretch": true, "proportional": true, "center": true, "hint": "Product\\u0027s logo", "showHint": true}');
    pas.PAT_u.frmMain.lblSDPrice4 = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.lblSDPrice4.FName = "lblSDPrice4";
    $mod.Place(pas.PAT_u.frmMain.lblSDPrice4.H,pas.PAT_u.frmMain.pnlSDeliveries.H,'{"x": 597, "y": 56, "w": 137, "h": 19, "hint": "Price of Product", "autosize": false, "text": "<Price>", "fontPx": 16, "fontName": "Roboto", "fontColor": 0, "bold": true, "underline": false, "center":' + " true}");
    pas.PAT_u.frmMain.btnSDeliveriesNext = pas["Vcl.StdCtrls"].TButton.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.btnSDeliveriesNext.FName = "btnSDeliveriesNext";
    $mod.Place(pas.PAT_u.frmMain.btnSDeliveriesNext.H,pas.PAT_u.frmMain.pnlSDeliveries.H,'{"x": 760, "y": 0, "w": 29, "h": 96, "hint": "Next product", "wrap": true, "text": ">", "fontPx": 48, "fontName": "Roboto", "fontColor": 0, "bold": true, "underline": false}');
    pas.PAT_u.frmMain.btnSDeliveriesNext.OnClick = rtl.createCallback(pas.PAT_u.frmMain,"btnSDeliveriesNextClick");
    pas.PAT_u.frmMain.btnSDeliveriesPrevious = pas["Vcl.StdCtrls"].TButton.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.btnSDeliveriesPrevious.FName = "btnSDeliveriesPrevious";
    $mod.Place(pas.PAT_u.frmMain.btnSDeliveriesPrevious.H,pas.PAT_u.frmMain.pnlSDeliveries.H,'{"x": 5, "y": 0, "w": 29, "h": 96, "hint": "Previous Product", "wrap": true, "text": "<", "fontPx": 48, "fontName": "Roboto", "fontColor": 0, "bold": true, "underline": false}');
    pas.PAT_u.frmMain.btnSDeliveriesPrevious.OnClick = rtl.createCallback(pas.PAT_u.frmMain,"btnSDeliveriesPreviousClick");
    pas.PAT_u.frmMain.btnSDView1 = pas["Vcl.StdCtrls"].TButton.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.btnSDView1.FName = "btnSDView1";
    $mod.Place(pas.PAT_u.frmMain.btnSDView1.H,pas.PAT_u.frmMain.pnlSDeliveries.H,'{"x": 53, "y": 75, "w": 137, "h": 18, "hint": "View Product", "text": "View Product", "fontPx": 13, "fontName": "Roboto", "fontColor": 0, "bold": false, "underline": false}');
    pas.PAT_u.frmMain.btnSDView1.OnClick = rtl.createCallback(pas.PAT_u.frmMain,"btnSDView1Click");
    pas.PAT_u.frmMain.btnSDWishlist1 = pas["Vcl.StdCtrls"].TButton.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.btnSDWishlist1.FName = "btnSDWishlist1";
    $mod.Place(pas.PAT_u.frmMain.btnSDWishlist1.H,pas.PAT_u.frmMain.pnlSDeliveries.H,'{"x": 133, "y": 0, "w": 57, "h": 17, "wrap": true, "text": "+ Wishlist", "fontPx": 10, "fontName": "Roboto", "fontColor": 0, "bold": false, "underline": false}');
    pas.PAT_u.frmMain.btnSDWishlist1.OnClick = rtl.createCallback(pas.PAT_u.frmMain,"btnSDWishlist1Click");
    pas.PAT_u.frmMain.btnSDView2 = pas["Vcl.StdCtrls"].TButton.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.btnSDView2.FName = "btnSDView2";
    $mod.Place(pas.PAT_u.frmMain.btnSDView2.H,pas.PAT_u.frmMain.pnlSDeliveries.H,'{"x": 225, "y": 75, "w": 137, "h": 18, "hint": "View Product", "text": "View Product", "fontPx": 13, "fontName": "Roboto", "fontColor": 0, "bold": false, "underline": false}');
    pas.PAT_u.frmMain.btnSDView2.OnClick = rtl.createCallback(pas.PAT_u.frmMain,"btnSDView2Click");
    pas.PAT_u.frmMain.btnSDWishlist2 = pas["Vcl.StdCtrls"].TButton.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.btnSDWishlist2.FName = "btnSDWishlist2";
    $mod.Place(pas.PAT_u.frmMain.btnSDWishlist2.H,pas.PAT_u.frmMain.pnlSDeliveries.H,'{"x": 305, "y": 0, "w": 57, "h": 17, "wrap": true, "text": "+ Wishlist", "fontPx": 10, "fontName": "Roboto", "fontColor": 0, "bold": false, "underline": false}');
    pas.PAT_u.frmMain.btnSDWishlist2.OnClick = rtl.createCallback(pas.PAT_u.frmMain,"btnSDWishlist2Click");
    pas.PAT_u.frmMain.btnSDView3 = pas["Vcl.StdCtrls"].TButton.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.btnSDView3.FName = "btnSDView3";
    $mod.Place(pas.PAT_u.frmMain.btnSDView3.H,pas.PAT_u.frmMain.pnlSDeliveries.H,'{"x": 421, "y": 75, "w": 137, "h": 18, "hint": "View Product", "text": "View Product", "fontPx": 13, "fontName": "Roboto", "fontColor": 0, "bold": false, "underline": false}');
    pas.PAT_u.frmMain.btnSDView3.OnClick = rtl.createCallback(pas.PAT_u.frmMain,"btnSDView3Click");
    pas.PAT_u.frmMain.btnSDWishlist3 = pas["Vcl.StdCtrls"].TButton.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.btnSDWishlist3.FName = "btnSDWishlist3";
    $mod.Place(pas.PAT_u.frmMain.btnSDWishlist3.H,pas.PAT_u.frmMain.pnlSDeliveries.H,'{"x": 501, "y": 0, "w": 57, "h": 17, "wrap": true, "text": "+ Wishlist", "fontPx": 10, "fontName": "Roboto", "fontColor": 0, "bold": false, "underline": false}');
    pas.PAT_u.frmMain.btnSDWishlist3.OnClick = rtl.createCallback(pas.PAT_u.frmMain,"btnSDWishlist3Click");
    pas.PAT_u.frmMain.btnSDView4 = pas["Vcl.StdCtrls"].TButton.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.btnSDView4.FName = "btnSDView4";
    $mod.Place(pas.PAT_u.frmMain.btnSDView4.H,pas.PAT_u.frmMain.pnlSDeliveries.H,'{"x": 597, "y": 75, "w": 137, "h": 18, "hint": "View Product", "text": "View Product", "fontPx": 13, "fontName": "Roboto", "fontColor": 0, "bold": false, "underline": false}');
    pas.PAT_u.frmMain.btnSDView4.OnClick = rtl.createCallback(pas.PAT_u.frmMain,"btnSDView4Click");
    pas.PAT_u.frmMain.btnSDWishlist4 = pas["Vcl.StdCtrls"].TButton.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.btnSDWishlist4.FName = "btnSDWishlist4";
    $mod.Place(pas.PAT_u.frmMain.btnSDWishlist4.H,pas.PAT_u.frmMain.pnlSDeliveries.H,'{"x": 685, "y": 0, "w": 57, "h": 17, "wrap": true, "text": "+ Wishlist", "fontPx": 10, "fontName": "Roboto", "fontColor": 0, "bold": false, "underline": false}');
    pas.PAT_u.frmMain.btnSDWishlist4.OnClick = rtl.createCallback(pas.PAT_u.frmMain,"btnSDWishlist4Click");
    pas.PAT_u.frmMain.tsViewProduct = pas["Vcl.ComCtrls"].TTabSheet.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.tsViewProduct.FName = "tsViewProduct";
    $mod.Place(pas.PAT_u.frmMain.tsViewProduct.H,pas.PAT_u.frmMain.pcMain.H,'{"x": 4, "y": 24, "w": 905, "h": 562}');
    pas.PAT_u.frmMain.imgVPBg = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.imgVPBg.FName = "imgVPBg";
    $mod.Place(pas.PAT_u.frmMain.imgVPBg.H,pas.PAT_u.frmMain.tsViewProduct.H,'{"x": 0, "y": 0, "w": 804, "h": 556, "pic": "dfm_frmmain_imgvpbg", "stretch": true}');
    pas.PAT_u.frmMain.lblVPName = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.lblVPName.FName = "lblVPName";
    $mod.Place(pas.PAT_u.frmMain.lblVPName.H,pas.PAT_u.frmMain.tsViewProduct.H,'{"x": 40, "y": 112, "w": 257, "h": 49, "wrap": true, "autosize": false, "text": "<ProductName>", "fontPx": 19, "fontName": "Roboto", "fontColor": 0, "bold": true, "underline": false, "center": true, "' + 'layout": "tlCenter"}');
    pas.PAT_u.frmMain.imgVPLogo = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.imgVPLogo.FName = "imgVPLogo";
    $mod.Place(pas.PAT_u.frmMain.imgVPLogo.H,pas.PAT_u.frmMain.tsViewProduct.H,'{"x": 48, "y": 169, "w": 241, "h": 229, "stretch": true, "proportional": true, "center": true}');
    pas.PAT_u.frmMain.imgBack9 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.imgBack9.FName = "imgBack9";
    $mod.Place(pas.PAT_u.frmMain.imgBack9.H,pas.PAT_u.frmMain.tsViewProduct.H,'{"x": 3, "y": 3, "w": 110, "h": 36, "pic": "dfm_frmmain_imgback9", "stretch": true, "proportional": true}');
    pas.PAT_u.frmMain.imgBack9.OnClick = rtl.createCallback(pas.PAT_u.frmMain,"imgBack9Click");
    pas.PAT_u.frmMain.lblCurrentSellerID = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.lblCurrentSellerID.FName = "lblCurrentSellerID";
    $mod.Place(pas.PAT_u.frmMain.lblCurrentSellerID.H,pas.PAT_u.frmMain.tsViewProduct.H,'{"x": 304, "y": 40, "w": 4, "h": 19, "visible": false, "text": ""}');
    pas.PAT_u.frmMain.lblVPAvailableBalance = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.lblVPAvailableBalance.FName = "lblVPAvailableBalance";
    $mod.Place(pas.PAT_u.frmMain.lblVPAvailableBalance.H,pas.PAT_u.frmMain.tsViewProduct.H,'{"x": 633, "y": 191, "w": 133, "h": 37, "hint": "The amount of points you have after subtracting all of your pending orders\\u0027 prices", "wrap": true, "autosize": false, "text": "Available balance:"' + ', "fontPx": 16, "fontName": "Roboto", "fontColor": 32768, "bold": true, "underline": false, "center": true}');
    pas.PAT_u.frmMain.scrlbxVPInfo = pas["Vcl.Forms"].TScrollBox.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.scrlbxVPInfo.FName = "scrlbxVPInfo";
    $mod.Place(pas.PAT_u.frmMain.scrlbxVPInfo.H,pas.PAT_u.frmMain.tsViewProduct.H,'{"x": 320, "y": 130, "w": 279, "h": 380, "flat": true, "scrollTop": 0}');
    pas.PAT_u.frmMain.scrlbxVPInfo.OnMouseWheelDown = rtl.createCallback(pas.PAT_u.frmMain,"scrlbxVPInfoMouseWheelDown");
    pas.PAT_u.frmMain.scrlbxVPInfo.OnMouseWheelUp = rtl.createCallback(pas.PAT_u.frmMain,"scrlbxVPInfoMouseWheelUp");
    pas.PAT_u.frmMain.pnlVPInfo = pas["Vcl.ExtCtrls"].TPanel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.pnlVPInfo.FName = "pnlVPInfo";
    $mod.Place(pas.PAT_u.frmMain.pnlVPInfo.H,pas.PAT_u.frmMain.scrlbxVPInfo.H,'{"x": 0, "y": 0, "w": 281, "h": 730, "color": 15793151}');
    pas.PAT_u.frmMain.lblVPSeller = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.lblVPSeller.FName = "lblVPSeller";
    $mod.Place(pas.PAT_u.frmMain.lblVPSeller.H,pas.PAT_u.frmMain.pnlVPInfo.H,'{"x": 8, "y": 12, "w": 257, "h": 19, "autosize": false, "text": "Seller:", "fontPx": 15, "fontName": "Roboto", "fontColor": 32768, "bold": false, "underline": false}');
    pas.PAT_u.frmMain.lblVPDeliveryTime = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.lblVPDeliveryTime.FName = "lblVPDeliveryTime";
    $mod.Place(pas.PAT_u.frmMain.lblVPDeliveryTime.H,pas.PAT_u.frmMain.pnlVPInfo.H,'{"x": 8, "y": 29, "w": 159, "h": 18, "text": "Expected delivery time:", "fontPx": 15, "fontName": "Roboto", "fontColor": 32768, "bold": false, "underline": false}');
    pas.PAT_u.frmMain.lblVPStock = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.lblVPStock.FName = "lblVPStock";
    $mod.Place(pas.PAT_u.frmMain.lblVPStock.H,pas.PAT_u.frmMain.pnlVPInfo.H,'{"x": 8, "y": 45, "w": 59, "h": 18, "text": "In stock:", "fontPx": 15, "fontName": "Roboto", "fontColor": 32768, "bold": false, "underline": false}');
    pas.PAT_u.frmMain.lblVPReview = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.lblVPReview.FName = "lblVPReview";
    $mod.Place(pas.PAT_u.frmMain.lblVPReview.H,pas.PAT_u.frmMain.pnlVPInfo.H,'{"x": 32, "y": 460, "w": 196, "h": 19, "text": "Average user Review Score:"}');
    pas.PAT_u.frmMain.imgVPReviewScore = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.imgVPReviewScore.FName = "imgVPReviewScore";
    $mod.Place(pas.PAT_u.frmMain.imgVPReviewScore.H,pas.PAT_u.frmMain.pnlVPInfo.H,'{"x": 8, "y": 502, "w": 250, "h": 49, "pic": "dfm_frmmain_imgvpreviewscore", "stretch": true, "proportional": true}');
    pas.PAT_u.frmMain.lblVP1Stars = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.lblVP1Stars.FName = "lblVP1Stars";
    $mod.Place(pas.PAT_u.frmMain.lblVP1Stars.H,pas.PAT_u.frmMain.pnlVPInfo.H,'{"x": 8, "y": 344, "w": 54, "h": 15, "text": "1 Stars: 2", "fontPx": 13, "fontName": "Roboto", "fontColor": 255, "bold": false, "underline": false}');
    pas.PAT_u.frmMain.lblVP2Stars = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.lblVP2Stars.FName = "lblVP2Stars";
    $mod.Place(pas.PAT_u.frmMain.lblVP2Stars.H,pas.PAT_u.frmMain.pnlVPInfo.H,'{"x": 8, "y": 365, "w": 54, "h": 15, "text": "2 Stars: 5", "fontPx": 13, "fontName": "Roboto", "fontColor": 255, "bold": false, "underline": false}');
    pas.PAT_u.frmMain.lblVP3Stars = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.lblVP3Stars.FName = "lblVP3Stars";
    $mod.Place(pas.PAT_u.frmMain.lblVP3Stars.H,pas.PAT_u.frmMain.pnlVPInfo.H,'{"x": 8, "y": 388, "w": 54, "h": 15, "text": "3 Stars: 1", "fontPx": 13, "fontName": "Roboto", "fontColor": 32896, "bold": false, "underline": false}');
    pas.PAT_u.frmMain.lblVP4Stars = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.lblVP4Stars.FName = "lblVP4Stars";
    $mod.Place(pas.PAT_u.frmMain.lblVP4Stars.H,pas.PAT_u.frmMain.pnlVPInfo.H,'{"x": 8, "y": 411, "w": 54, "h": 15, "text": "4 Stars: 0", "fontPx": 13, "fontName": "Roboto", "fontColor": 32768, "bold": false, "underline": false}');
    pas.PAT_u.frmMain.lblVP5Stars = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.lblVP5Stars.FName = "lblVP5Stars";
    $mod.Place(pas.PAT_u.frmMain.lblVP5Stars.H,pas.PAT_u.frmMain.pnlVPInfo.H,'{"x": 8, "y": 432, "w": 54, "h": 15, "text": "5 Stars: 0", "fontPx": 13, "fontName": "Roboto", "fontColor": 32768, "bold": false, "underline": false}');
    pas.PAT_u.frmMain.lblVPAdmin = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.lblVPAdmin.FName = "lblVPAdmin";
    $mod.Place(pas.PAT_u.frmMain.lblVPAdmin.H,pas.PAT_u.frmMain.pnlVPInfo.H,'{"x": 40, "y": 642, "w": 186, "h": 19, "text": "Admin-Verified eco-score:"}');
    pas.PAT_u.frmMain.lblVPReviewScore = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.lblVPReviewScore.FName = "lblVPReviewScore";
    $mod.Place(pas.PAT_u.frmMain.lblVPReviewScore.H,pas.PAT_u.frmMain.pnlVPInfo.H,'{"x": 8, "y": 480, "w": 249, "h": 19, "hint": "Displayed score is rounded to highest whole number", "autosize": false, "text": "1.89", "fontPx": 16, "fontName": "Roboto", "fontColor": 255, "bold": tru' + 'e, "underline": false, "center": true}');
    pas.PAT_u.frmMain.imgVPEcoScore = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.imgVPEcoScore.FName = "imgVPEcoScore";
    $mod.Place(pas.PAT_u.frmMain.imgVPEcoScore.H,pas.PAT_u.frmMain.pnlVPInfo.H,'{"x": 8, "y": 681, "w": 250, "h": 49, "pic": "dfm_frmmain_imgvpecoscore", "stretch": true, "proportional": true}');
    pas.PAT_u.frmMain.lblVPEcoScore = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.lblVPEcoScore.FName = "lblVPEcoScore";
    $mod.Place(pas.PAT_u.frmMain.lblVPEcoScore.H,pas.PAT_u.frmMain.pnlVPInfo.H,'{"x": 8, "y": 660, "w": 249, "h": 19, "autosize": false, "text": "4.6", "fontPx": 16, "fontName": "Roboto", "fontColor": 32768, "bold": true, "underline": false, "center": true}');
    pas.PAT_u.frmMain.lblVPLocation = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.lblVPLocation.FName = "lblVPLocation";
    $mod.Place(pas.PAT_u.frmMain.lblVPLocation.H,pas.PAT_u.frmMain.pnlVPInfo.H,'{"x": 8, "y": 62, "w": 249, "h": 43, "wrap": true, "autosize": false, "text": "Location:", "fontPx": 15, "fontName": "Roboto", "fontColor": 32768, "bold": false, "underline": false}');
    pas.PAT_u.frmMain.memVPDescription = pas["Vcl.StdCtrls"].TMemo.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.memVPDescription.FName = "memVPDescription";
    $mod.Place(pas.PAT_u.frmMain.memVPDescription.H,pas.PAT_u.frmMain.pnlVPInfo.H,'{"x": 0, "y": 110, "w": 249, "h": 227, "readonly": true, "fontPx": 12, "fontName": "Roboto", "fontColor": 0, "bold": false, "underline": false}');
    pas.PAT_u.frmMain.memVPDescription.OnMouseLeave = rtl.createCallback(pas.PAT_u.frmMain,"memVPDescriptionMouseLeave");
    pas.PAT_u.frmMain.memVPDescription.OnMouseEnter = rtl.createCallback(pas.PAT_u.frmMain,"memVPDescriptionMouseEnter");
    pas.PAT_u.frmMain.pbVP1Stars = pas["Vcl.ComCtrls"].TProgressBar.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.pbVP1Stars.FName = "pbVP1Stars";
    $mod.Place(pas.PAT_u.frmMain.pbVP1Stars.H,pas.PAT_u.frmMain.pnlVPInfo.H,'{"x": 80, "y": 343, "w": 174, "h": 17, "hint": "Shows %"}');
    pas.PAT_u.frmMain.pbVP5Stars = pas["Vcl.ComCtrls"].TProgressBar.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.pbVP5Stars.FName = "pbVP5Stars";
    $mod.Place(pas.PAT_u.frmMain.pbVP5Stars.H,pas.PAT_u.frmMain.pnlVPInfo.H,'{"x": 80, "y": 433, "w": 174, "h": 17}');
    pas.PAT_u.frmMain.pbVP3Stars = pas["Vcl.ComCtrls"].TProgressBar.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.pbVP3Stars.FName = "pbVP3Stars";
    $mod.Place(pas.PAT_u.frmMain.pbVP3Stars.H,pas.PAT_u.frmMain.pnlVPInfo.H,'{"x": 80, "y": 387, "w": 174, "h": 17, "position": 13}');
    pas.PAT_u.frmMain.pbVP4Stars = pas["Vcl.ComCtrls"].TProgressBar.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.pbVP4Stars.FName = "pbVP4Stars";
    $mod.Place(pas.PAT_u.frmMain.pbVP4Stars.H,pas.PAT_u.frmMain.pnlVPInfo.H,'{"x": 80, "y": 410, "w": 174, "h": 17}');
    pas.PAT_u.frmMain.pbVP2Stars = pas["Vcl.ComCtrls"].TProgressBar.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.pbVP2Stars.FName = "pbVP2Stars";
    $mod.Place(pas.PAT_u.frmMain.pbVP2Stars.H,pas.PAT_u.frmMain.pnlVPInfo.H,'{"x": 80, "y": 364, "w": 174, "h": 17, "position": 63}');
    pas.PAT_u.frmMain.btnVPWriteReview = pas["Vcl.StdCtrls"].TButton.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.btnVPWriteReview.FName = "btnVPWriteReview";
    $mod.Place(pas.PAT_u.frmMain.btnVPWriteReview.H,pas.PAT_u.frmMain.pnlVPInfo.H,'{"x": 8, "y": 557, "w": 249, "h": 25, "hint": "If you have already reviewed this product you can edit your review", "text": "Write review"}');
    pas.PAT_u.frmMain.btnVPWriteReview.OnClick = rtl.createCallback(pas.PAT_u.frmMain,"btnVPWriteReviewClick");
    pas.PAT_u.frmMain.btnVPReviews1 = pas["Vcl.StdCtrls"].TButton.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.btnVPReviews1.FName = "btnVPReviews1";
    $mod.Place(pas.PAT_u.frmMain.btnVPReviews1.H,pas.PAT_u.frmMain.pnlVPInfo.H,'{"x": 8, "y": 588, "w": 249, "h": 25, "text": "View reviews"}');
    pas.PAT_u.frmMain.btnVPReviews1.OnClick = rtl.createCallback(pas.PAT_u.frmMain,"btnVPReviews1Click");
    pas.PAT_u.frmMain.pnlVP2 = pas["Vcl.ExtCtrls"].TPanel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.pnlVP2.FName = "pnlVP2";
    $mod.Place(pas.PAT_u.frmMain.pnlVP2.H,pas.PAT_u.frmMain.tsViewProduct.H,'{"x": 630, "y": 235, "w": 147, "h": 106, "color": 15793151}');
    pas.PAT_u.frmMain.imgVPOrder = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.imgVPOrder.FName = "imgVPOrder";
    $mod.Place(pas.PAT_u.frmMain.imgVPOrder.H,pas.PAT_u.frmMain.pnlVP2.H,'{"x": 4, "y": 65, "w": 137, "h": 35, "pic": "dfm_frmmain_imgvporder", "stretch": true, "proportional": true}');
    pas.PAT_u.frmMain.lblVPOrder = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.lblVPOrder.FName = "lblVPOrder";
    $mod.Place(pas.PAT_u.frmMain.lblVPOrder.H,pas.PAT_u.frmMain.pnlVP2.H,'{"x": 4, "y": 65, "w": 137, "h": 36, "autosize": false, "text": "Order      ", "fontPx": 24, "fontName": "Roboto", "fontColor": 65280, "bold": true, "underline": false, "center": true, "layout": "tlCe' + 'nter"}');
    pas.PAT_u.frmMain.lblVPOrder.OnClick = rtl.createCallback(pas.PAT_u.frmMain,"lblVPOrderClick");
    pas.PAT_u.frmMain.lblVPPrice = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.lblVPPrice.FName = "lblVPPrice";
    $mod.Place(pas.PAT_u.frmMain.lblVPPrice.H,pas.PAT_u.frmMain.pnlVP2.H,'{"x": 3, "y": 9, "w": 143, "h": 19, "autosize": false, "text": "<Price>", "fontPx": 16, "fontName": "Roboto", "fontColor": 0, "bold": true, "underline": false, "center": true}');
    pas.PAT_u.frmMain.btnVPWishList = pas["Vcl.StdCtrls"].TButton.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.btnVPWishList.FName = "btnVPWishList";
    $mod.Place(pas.PAT_u.frmMain.btnVPWishList.H,pas.PAT_u.frmMain.pnlVP2.H,'{"x": -1, "y": 34, "w": 148, "h": 25, "text": "Remove from Wishlist", "fontPx": 13, "fontName": "Roboto", "fontColor": 0, "bold": true, "underline": false}');
    pas.PAT_u.frmMain.btnVPWishList.OnClick = rtl.createCallback(pas.PAT_u.frmMain,"btnVPWishListClick");
    pas.PAT_u.frmMain.btnVPEditProduct = pas["Vcl.StdCtrls"].TButton.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.btnVPEditProduct.FName = "btnVPEditProduct";
    $mod.Place(pas.PAT_u.frmMain.btnVPEditProduct.H,pas.PAT_u.frmMain.tsViewProduct.H,'{"x": 623, "y": 201, "w": 161, "h": 25, "text": "Edit Product"}');
    pas.PAT_u.frmMain.btnVPEditProduct.OnClick = rtl.createCallback(pas.PAT_u.frmMain,"btnVPEditProductClick");
    pas.PAT_u.frmMain.tsEditProduct = pas["Vcl.ComCtrls"].TTabSheet.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.tsEditProduct.FName = "tsEditProduct";
    $mod.Place(pas.PAT_u.frmMain.tsEditProduct.H,pas.PAT_u.frmMain.pcMain.H,'{"x": 4, "y": 24, "w": 905, "h": 562}');
    pas.PAT_u.frmMain.imgEPBg = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.imgEPBg.FName = "imgEPBg";
    $mod.Place(pas.PAT_u.frmMain.imgEPBg.H,pas.PAT_u.frmMain.tsEditProduct.H,'{"x": 3, "y": 0, "w": 804, "h": 553, "pic": "dfm_frmmain_imgepbg", "stretch": true}');
    pas.PAT_u.frmMain.imgEPBack = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.imgEPBack.FName = "imgEPBack";
    $mod.Place(pas.PAT_u.frmMain.imgEPBack.H,pas.PAT_u.frmMain.tsEditProduct.H,'{"x": 3, "y": 3, "w": 110, "h": 36, "pic": "dfm_frmmain_imgepback", "stretch": true, "proportional": true}');
    pas.PAT_u.frmMain.imgEPBack.OnClick = rtl.createCallback(pas.PAT_u.frmMain,"imgEPBackClick");
    pas.PAT_u.frmMain.lblEPStock = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.lblEPStock.FName = "lblEPStock";
    $mod.Place(pas.PAT_u.frmMain.lblEPStock.H,pas.PAT_u.frmMain.tsEditProduct.H,'{"x": 304, "y": 344, "w": 44, "h": 19, "text": "Stock:"}');
    pas.PAT_u.frmMain.lblEPPrice = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.lblEPPrice.FName = "lblEPPrice";
    $mod.Place(pas.PAT_u.frmMain.lblEPPrice.H,pas.PAT_u.frmMain.tsEditProduct.H,'{"x": 308, "y": 379, "w": 40, "h": 19, "text": "Price:"}');
    pas.PAT_u.frmMain.lblEPDeliveryTime = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.lblEPDeliveryTime.FName = "lblEPDeliveryTime";
    $mod.Place(pas.PAT_u.frmMain.lblEPDeliveryTime.H,pas.PAT_u.frmMain.tsEditProduct.H,'{"x": 252, "y": 414, "w": 96, "h": 19, "text": "Delivery time:"}');
    pas.PAT_u.frmMain.lblEPProductName = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.lblEPProductName.FName = "lblEPProductName";
    $mod.Place(pas.PAT_u.frmMain.lblEPProductName.H,pas.PAT_u.frmMain.tsEditProduct.H,'{"x": 233, "y": 16, "w": 321, "h": 19, "autosize": false, "text": "<Productname>", "center": true}');
    pas.PAT_u.frmMain.lblEPAmountSold = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.lblEPAmountSold.FName = "lblEPAmountSold";
    $mod.Place(pas.PAT_u.frmMain.lblEPAmountSold.H,pas.PAT_u.frmMain.tsEditProduct.H,'{"x": 317, "y": 477, "w": 94, "h": 19, "text": "Amount sold:"}');
    pas.PAT_u.frmMain.lblEPCantEdit = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.lblEPCantEdit.FName = "lblEPCantEdit";
    $mod.Place(pas.PAT_u.frmMain.lblEPCantEdit.H,pas.PAT_u.frmMain.tsEditProduct.H,'{"x": 233, "y": 3, "w": 319, "h": 35, "wrap": true, "autosize": false, "text": "Can\\u0027t edit product since it has pending deliveries", "color": 255, "fontPx": 13, "fontName": "Roboto", "fontColor":' + ' 255, "bold": false, "underline": false, "center": true}');
    pas.PAT_u.frmMain.pnlEPLogo = pas["Vcl.ExtCtrls"].TPanel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.pnlEPLogo.FName = "pnlEPLogo";
    $mod.Place(pas.PAT_u.frmMain.pnlEPLogo.H,pas.PAT_u.frmMain.tsEditProduct.H,'{"x": 233, "y": 120, "w": 321, "h": 191}');
    pas.PAT_u.frmMain.imgEPLogo = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.imgEPLogo.FName = "imgEPLogo";
    $mod.Place(pas.PAT_u.frmMain.imgEPLogo.H,pas.PAT_u.frmMain.pnlEPLogo.H,'{"x": 0, "y": 0, "w": 321, "h": 191, "stretch": true, "proportional": true, "center": true}');
    pas.PAT_u.frmMain.btnEPEditlogo = pas["Vcl.StdCtrls"].TButton.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.btnEPEditlogo.FName = "btnEPEditlogo";
    $mod.Place(pas.PAT_u.frmMain.btnEPEditlogo.H,pas.PAT_u.frmMain.tsEditProduct.H,'{"x": 233, "y": 313, "w": 321, "h": 25, "text": "Edit Logo"}');
    pas.PAT_u.frmMain.btnEPEditlogo.OnClick = rtl.createCallback(pas.PAT_u.frmMain,"btnEPEditlogoClick");
    pas.PAT_u.frmMain.sedEPStock = pas["Vcl.Samples.Spin"].TSpinEdit.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.sedEPStock.FName = "sedEPStock";
    $mod.Place(pas.PAT_u.frmMain.sedEPStock.H,pas.PAT_u.frmMain.tsEditProduct.H,'{"x": 354, "y": 341, "w": 57, "h": 29, "min": 0, "max": 500, "value": 0}');
    pas.PAT_u.frmMain.btnEPUpdatestock = pas["Vcl.StdCtrls"].TButton.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.btnEPUpdatestock.FName = "btnEPUpdatestock";
    $mod.Place(pas.PAT_u.frmMain.btnEPUpdatestock.H,pas.PAT_u.frmMain.tsEditProduct.H,'{"x": 417, "y": 340, "w": 104, "h": 29, "text": "Update stock"}');
    pas.PAT_u.frmMain.btnEPUpdatestock.OnClick = rtl.createCallback(pas.PAT_u.frmMain,"btnEPUpdatestockClick");
    pas.PAT_u.frmMain.sedEPPrice = pas["Vcl.Samples.Spin"].TSpinEdit.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.sedEPPrice.FName = "sedEPPrice";
    $mod.Place(pas.PAT_u.frmMain.sedEPPrice.H,pas.PAT_u.frmMain.tsEditProduct.H,'{"x": 354, "y": 376, "w": 57, "h": 29, "min": 1, "max": 9999, "value": 1}');
    pas.PAT_u.frmMain.btnEPUpdatePrice = pas["Vcl.StdCtrls"].TButton.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.btnEPUpdatePrice.FName = "btnEPUpdatePrice";
    $mod.Place(pas.PAT_u.frmMain.btnEPUpdatePrice.H,pas.PAT_u.frmMain.tsEditProduct.H,'{"x": 417, "y": 376, "w": 104, "h": 29, "text": "Update price"}');
    pas.PAT_u.frmMain.btnEPUpdatePrice.OnClick = rtl.createCallback(pas.PAT_u.frmMain,"btnEPUpdatePriceClick");
    pas.PAT_u.frmMain.sedEPDeliveryTime = pas["Vcl.Samples.Spin"].TSpinEdit.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.sedEPDeliveryTime.FName = "sedEPDeliveryTime";
    $mod.Place(pas.PAT_u.frmMain.sedEPDeliveryTime.H,pas.PAT_u.frmMain.tsEditProduct.H,'{"x": 354, "y": 411, "w": 57, "h": 29, "min": 1, "max": 480, "value": 1}');
    pas.PAT_u.frmMain.btnEPUpdateTime = pas["Vcl.StdCtrls"].TButton.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.btnEPUpdateTime.FName = "btnEPUpdateTime";
    $mod.Place(pas.PAT_u.frmMain.btnEPUpdateTime.H,pas.PAT_u.frmMain.tsEditProduct.H,'{"x": 417, "y": 411, "w": 104, "h": 29, "text": "Update time"}');
    pas.PAT_u.frmMain.btnEPUpdateTime.OnClick = rtl.createCallback(pas.PAT_u.frmMain,"btnEPUpdateTimeClick");
    pas.PAT_u.frmMain.edtEPProductName = pas["Vcl.StdCtrls"].TEdit.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.edtEPProductName.FName = "edtEPProductName";
    $mod.Place(pas.PAT_u.frmMain.edtEPProductName.H,pas.PAT_u.frmMain.tsEditProduct.H,'{"x": 233, "y": 36, "w": 321, "h": 27, "textHint": "New Product Name"}');
    pas.PAT_u.frmMain.btnEPUpdateName = pas["Vcl.StdCtrls"].TButton.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.btnEPUpdateName.FName = "btnEPUpdateName";
    $mod.Place(pas.PAT_u.frmMain.btnEPUpdateName.H,pas.PAT_u.frmMain.tsEditProduct.H,'{"x": 233, "y": 65, "w": 321, "h": 25, "text": "Update Product Name"}');
    pas.PAT_u.frmMain.btnEPUpdateName.OnClick = rtl.createCallback(pas.PAT_u.frmMain,"btnEPUpdateNameClick");
    pas.PAT_u.frmMain.btnEPViewProduct = pas["Vcl.StdCtrls"].TButton.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.btnEPViewProduct.FName = "btnEPViewProduct";
    $mod.Place(pas.PAT_u.frmMain.btnEPViewProduct.H,pas.PAT_u.frmMain.tsEditProduct.H,'{"x": 233, "y": 446, "w": 321, "h": 25, "text": "View Product"}');
    pas.PAT_u.frmMain.btnEPChooseLogo = pas["Vcl.StdCtrls"].TButton.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.btnEPChooseLogo.FName = "btnEPChooseLogo";
    $mod.Place(pas.PAT_u.frmMain.btnEPChooseLogo.H,pas.PAT_u.frmMain.tsEditProduct.H,'{"x": 234, "y": 93, "w": 155, "h": 25, "text": "Choose picture"}');
    pas.PAT_u.frmMain.btnEPChooseLogo.OnClick = rtl.createCallback(pas.PAT_u.frmMain,"btnEPChooseLogoClick");
    pas.PAT_u.frmMain.btnEPResetLogo = pas["Vcl.StdCtrls"].TButton.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.btnEPResetLogo.FName = "btnEPResetLogo";
    $mod.Place(pas.PAT_u.frmMain.btnEPResetLogo.H,pas.PAT_u.frmMain.tsEditProduct.H,'{"x": 398, "y": 93, "w": 155, "h": 25, "text": "Reset Logo"}');
    pas.PAT_u.frmMain.btnEPResetLogo.OnClick = rtl.createCallback(pas.PAT_u.frmMain,"btnEPResetLogoClick");
    pas.PAT_u.frmMain.btnEPDelete = pas["Vcl.StdCtrls"].TButton.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.btnEPDelete.FName = "btnEPDelete";
    $mod.Place(pas.PAT_u.frmMain.btnEPDelete.H,pas.PAT_u.frmMain.tsEditProduct.H,'{"x": 234, "y": 498, "w": 320, "h": 43, "text": "Remove From Store", "fontPx": 33, "fontName": "Roboto", "fontColor": 0, "bold": true, "underline": false}');
    pas.PAT_u.frmMain.btnEPDelete.OnClick = rtl.createCallback(pas.PAT_u.frmMain,"btnEPDeleteClick");
    pas.PAT_u.frmMain.tsTransactions = pas["Vcl.ComCtrls"].TTabSheet.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.tsTransactions.FName = "tsTransactions";
    $mod.Place(pas.PAT_u.frmMain.tsTransactions.H,pas.PAT_u.frmMain.pcMain.H,'{"x": 4, "y": 24, "w": 905, "h": 562}');
    pas.PAT_u.frmMain.imgTransactionsBg = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.imgTransactionsBg.FName = "imgTransactionsBg";
    $mod.Place(pas.PAT_u.frmMain.imgTransactionsBg.H,pas.PAT_u.frmMain.tsTransactions.H,'{"x": 0, "y": 0, "w": 793, "h": 553, "pic": "dfm_frmmain_imgtransactionsbg", "stretch": true}');
    pas.PAT_u.frmMain.lblOrders = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.lblOrders.FName = "lblOrders";
    $mod.Place(pas.PAT_u.frmMain.lblOrders.H,pas.PAT_u.frmMain.tsTransactions.H,'{"x": 83, "y": 190, "w": 133, "h": 19, "text": "My pending orders", "fontPx": 16, "fontName": "Roboto", "fontColor": 32768, "bold": false, "underline": false}');
    pas.PAT_u.frmMain.lblDeliveries = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.lblDeliveries.FName = "lblDeliveries";
    $mod.Place(pas.PAT_u.frmMain.lblDeliveries.H,pas.PAT_u.frmMain.tsTransactions.H,'{"x": 315, "y": 190, "w": 156, "h": 19, "text": "My pending Deliveries", "fontPx": 16, "fontName": "Roboto", "fontColor": 255, "bold": false, "underline": false}');
    pas.PAT_u.frmMain.lblTransactions = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.lblTransactions.FName = "lblTransactions";
    $mod.Place(pas.PAT_u.frmMain.lblTransactions.H,pas.PAT_u.frmMain.tsTransactions.H,'{"x": 553, "y": 190, "w": 175, "h": 19, "text": "My finished transactions", "fontPx": 16, "fontName": "Roboto", "fontColor": 16711680, "bold": false, "underline": false}');
    pas.PAT_u.frmMain.lblTTransactions = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.lblTTransactions.FName = "lblTTransactions";
    $mod.Place(pas.PAT_u.frmMain.lblTTransactions.H,pas.PAT_u.frmMain.tsTransactions.H,'{"x": 295, "y": 48, "w": 206, "h": 29, "text": "All My transactions", "fontPx": 24, "fontName": "Roboto", "fontColor": 32768, "bold": true, "underline": false}');
    pas.PAT_u.frmMain.imgBack6 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.imgBack6.FName = "imgBack6";
    $mod.Place(pas.PAT_u.frmMain.imgBack6.H,pas.PAT_u.frmMain.tsTransactions.H,'{"x": 3, "y": 3, "w": 110, "h": 36, "pic": "dfm_frmmain_imgback6", "stretch": true, "proportional": true}');
    pas.PAT_u.frmMain.imgBack6.OnClick = rtl.createCallback(pas.PAT_u.frmMain,"imgBack6Click");
    pas.PAT_u.frmMain.btnOrdersDown = pas["Vcl.Buttons"].TBitBtn.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.btnOrdersDown.FName = "btnOrdersDown";
    $mod.Place(pas.PAT_u.frmMain.btnOrdersDown.H,pas.PAT_u.frmMain.tsTransactions.H,'{"x": 31, "y": 492, "w": 233, "h": 32, "glyph": "dfm_frmmain_btnordersdown"}');
    pas.PAT_u.frmMain.btnOrdersDown.OnClick = rtl.createCallback(pas.PAT_u.frmMain,"btnOrdersDownClick");
    pas.PAT_u.frmMain.btnOrdersUp = pas["Vcl.Buttons"].TBitBtn.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.btnOrdersUp.FName = "btnOrdersUp";
    $mod.Place(pas.PAT_u.frmMain.btnOrdersUp.H,pas.PAT_u.frmMain.tsTransactions.H,'{"x": 31, "y": 210, "w": 233, "h": 32, "glyph": "dfm_frmmain_btnordersup"}');
    pas.PAT_u.frmMain.btnOrdersUp.OnClick = rtl.createCallback(pas.PAT_u.frmMain,"btnOrdersUpClick");
    pas.PAT_u.frmMain.btnDeliveriesUp = pas["Vcl.Buttons"].TBitBtn.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.btnDeliveriesUp.FName = "btnDeliveriesUp";
    $mod.Place(pas.PAT_u.frmMain.btnDeliveriesUp.H,pas.PAT_u.frmMain.tsTransactions.H,'{"x": 275, "y": 210, "w": 239, "h": 32, "glyph": "dfm_frmmain_btndeliveriesup"}');
    pas.PAT_u.frmMain.btnDeliveriesUp.OnClick = rtl.createCallback(pas.PAT_u.frmMain,"btnDeliveriesUpClick");
    pas.PAT_u.frmMain.btnTransactionsUp = pas["Vcl.Buttons"].TBitBtn.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.btnTransactionsUp.FName = "btnTransactionsUp";
    $mod.Place(pas.PAT_u.frmMain.btnTransactionsUp.H,pas.PAT_u.frmMain.tsTransactions.H,'{"x": 526, "y": 210, "w": 232, "h": 32, "glyph": "dfm_frmmain_btntransactionsup", "showHint": true}');
    pas.PAT_u.frmMain.btnTransactionsUp.OnClick = rtl.createCallback(pas.PAT_u.frmMain,"btnTransactionsUpClick");
    pas.PAT_u.frmMain.btnDeliveriesDown = pas["Vcl.Buttons"].TBitBtn.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.btnDeliveriesDown.FName = "btnDeliveriesDown";
    $mod.Place(pas.PAT_u.frmMain.btnDeliveriesDown.H,pas.PAT_u.frmMain.tsTransactions.H,'{"x": 275, "y": 492, "w": 239, "h": 32, "glyph": "dfm_frmmain_btndeliveriesdown"}');
    pas.PAT_u.frmMain.btnDeliveriesDown.OnClick = rtl.createCallback(pas.PAT_u.frmMain,"btnDeliveriesDownClick");
    pas.PAT_u.frmMain.btnTransactionsDown = pas["Vcl.Buttons"].TBitBtn.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.btnTransactionsDown.FName = "btnTransactionsDown";
    $mod.Place(pas.PAT_u.frmMain.btnTransactionsDown.H,pas.PAT_u.frmMain.tsTransactions.H,'{"x": 526, "y": 492, "w": 232, "h": 32, "glyph": "dfm_frmmain_btntransactionsdown"}');
    pas.PAT_u.frmMain.btnTransactionsDown.OnClick = rtl.createCallback(pas.PAT_u.frmMain,"btnTransactionsDownClick");
    pas.PAT_u.frmMain.pnlTTransaction1 = pas["Vcl.ExtCtrls"].TPanel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.pnlTTransaction1.FName = "pnlTTransaction1";
    $mod.Place(pas.PAT_u.frmMain.pnlTTransaction1.H,pas.PAT_u.frmMain.tsTransactions.H,'{"x": 526, "y": 244, "w": 232, "h": 80}');
    pas.PAT_u.frmMain.lblTTransactionOrdered1 = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.lblTTransactionOrdered1.FName = "lblTTransactionOrdered1";
    $mod.Place(pas.PAT_u.frmMain.lblTTransactionOrdered1.H,pas.PAT_u.frmMain.pnlTTransaction1.H,'{"x": 3, "y": 55, "w": 67, "h": 13, "text": "Date ordered:", "fontPx": 11, "fontName": "Roboto", "fontColor": 0, "bold": true, "underline": false}');
    pas.PAT_u.frmMain.lblTTransactionBuyer1 = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.lblTTransactionBuyer1.FName = "lblTTransactionBuyer1";
    $mod.Place(pas.PAT_u.frmMain.lblTTransactionBuyer1.H,pas.PAT_u.frmMain.pnlTTransaction1.H,'{"x": 3, "y": 35, "w": 32, "h": 13, "hint": "Price you get paid when Product is delivered", "text": "Buyer:", "fontPx": 11, "fontName": "Roboto", "fontColor": 0, "bold": true, "underline": false}');
    pas.PAT_u.frmMain.lblTTransactionSeller1 = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.lblTTransactionSeller1.FName = "lblTTransactionSeller1";
    $mod.Place(pas.PAT_u.frmMain.lblTTransactionSeller1.H,pas.PAT_u.frmMain.pnlTTransaction1.H,'{"x": 3, "y": 25, "w": 32, "h": 13, "text": "Seller:", "fontPx": 11, "fontName": "Roboto", "fontColor": 0, "bold": true, "underline": false}');
    pas.PAT_u.frmMain.lblTTransactionName1 = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.lblTTransactionName1.FName = "lblTTransactionName1";
    $mod.Place(pas.PAT_u.frmMain.lblTTransactionName1.H,pas.PAT_u.frmMain.pnlTTransaction1.H,'{"x": 3, "y": 1, "w": 174, "h": 27, "wrap": true, "autosize": false, "text": "Name: Handmade African-Inspired Throw Pillow", "fontPx": 11, "fontName": "Roboto", "fontColor": 0, "bold": true, "underlin' + 'e": false}');
    pas.PAT_u.frmMain.lblTTransactionsDelivered1 = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.lblTTransactionsDelivered1.FName = "lblTTransactionsDelivered1";
    $mod.Place(pas.PAT_u.frmMain.lblTTransactionsDelivered1.H,pas.PAT_u.frmMain.pnlTTransaction1.H,'{"x": 3, "y": 66, "w": 76, "h": 13, "text": "Date Delivered:", "fontPx": 11, "fontName": "Roboto", "fontColor": 0, "bold": true, "underline": false}');
    pas.PAT_u.frmMain.lblTTransactionType1 = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.lblTTransactionType1.FName = "lblTTransactionType1";
    $mod.Place(pas.PAT_u.frmMain.lblTTransactionType1.H,pas.PAT_u.frmMain.pnlTTransaction1.H,'{"x": 180, "y": 3, "w": 48, "h": 15, "text": "Delivery", "fontPx": 13, "fontName": "Roboto", "fontColor": 32768, "bold": true, "underline": false}');
    pas.PAT_u.frmMain.lblTTransactionPrice1 = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.lblTTransactionPrice1.FName = "lblTTransactionPrice1";
    $mod.Place(pas.PAT_u.frmMain.lblTTransactionPrice1.H,pas.PAT_u.frmMain.pnlTTransaction1.H,'{"x": 3, "y": 45, "w": 32, "h": 13, "hint": "Price you get paid when Product is delivered", "text": "Price: ", "fontPx": 11, "fontName": "Roboto", "fontColor": 0, "bold": true, "underline": false}');
    pas.PAT_u.frmMain.pnlTTransactions1None = pas["Vcl.ExtCtrls"].TPanel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.pnlTTransactions1None.FName = "pnlTTransactions1None";
    $mod.Place(pas.PAT_u.frmMain.pnlTTransactions1None.H,pas.PAT_u.frmMain.pnlTTransaction1.H,'{"x": 0, "y": 0, "w": 232, "h": 80, "visible": false, "text": "No Transaction", "color": 15790320, "fontPx": 29, "fontName": "Roboto", "fontColor": 16711680, "bold": true, "underline": false}');
    pas.PAT_u.frmMain.pnlTOrders1 = pas["Vcl.ExtCtrls"].TPanel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.pnlTOrders1.FName = "pnlTOrders1";
    $mod.Place(pas.PAT_u.frmMain.pnlTOrders1.H,pas.PAT_u.frmMain.tsTransactions.H,'{"x": 31, "y": 244, "w": 233, "h": 80, "hint": "Click to view product"}');
    pas.PAT_u.frmMain.pnlTOrders1.OnClick = rtl.createCallback(pas.PAT_u.frmMain,"pnlTOrders1Click");
    pas.PAT_u.frmMain.imgTOrdersLogo1 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.imgTOrdersLogo1.FName = "imgTOrdersLogo1";
    $mod.Place(pas.PAT_u.frmMain.imgTOrdersLogo1.H,pas.PAT_u.frmMain.pnlTOrders1.H,'{"x": 2, "y": 5, "w": 70, "h": 70, "stretch": true, "proportional": true, "center": true, "hint": "Click to view product"}');
    pas.PAT_u.frmMain.imgTOrdersLogo1.OnClick = rtl.createCallback(pas.PAT_u.frmMain,"imgTOrdersLogo1Click");
    pas.PAT_u.frmMain.lblTOrdersName1 = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.lblTOrdersName1.FName = "lblTOrdersName1";
    $mod.Place(pas.PAT_u.frmMain.lblTOrdersName1.H,pas.PAT_u.frmMain.pnlTOrders1.H,'{"x": 76, "y": 5, "w": 149, "h": 26, "hint": "Click to view product", "wrap": true, "autosize": false, "text": "Name: Handmade African-Inspired Throw Pillow", "fontPx": 11, "fontName": "Roboto", "font' + 'Color": 0, "bold": true, "underline": false}');
    pas.PAT_u.frmMain.lblTOrdersName1.OnClick = rtl.createCallback(pas.PAT_u.frmMain,"lblTOrdersName1Click");
    pas.PAT_u.frmMain.lblTOrdersPrice1 = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.lblTOrdersPrice1.FName = "lblTOrdersPrice1";
    $mod.Place(pas.PAT_u.frmMain.lblTOrdersPrice1.H,pas.PAT_u.frmMain.pnlTOrders1.H,'{"x": 76, "y": 65, "w": 92, "h": 13, "hint": "Price you pay when you receive product", "text": "Price: 13005 coins", "fontPx": 11, "fontName": "Roboto", "fontColor": 0, "bold": true, "underline": fals' + "e}");
    pas.PAT_u.frmMain.lblTOrdersDate1 = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.lblTOrdersDate1.FName = "lblTOrdersDate1";
    $mod.Place(pas.PAT_u.frmMain.lblTOrdersDate1.H,pas.PAT_u.frmMain.pnlTOrders1.H,'{"x": 76, "y": 53, "w": 144, "h": 13, "text": "Date ordered: 28 March 2023", "fontPx": 11, "fontName": "Roboto", "fontColor": 0, "bold": true, "underline": false}');
    pas.PAT_u.frmMain.lblTOrdersSeller1 = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.lblTOrdersSeller1.FName = "lblTOrdersSeller1";
    $mod.Place(pas.PAT_u.frmMain.lblTOrdersSeller1.H,pas.PAT_u.frmMain.pnlTOrders1.H,'{"x": 76, "y": 30, "w": 32, "h": 13, "text": "Seller:", "fontPx": 11, "fontName": "Roboto", "fontColor": 0, "bold": true, "underline": false}');
    pas.PAT_u.frmMain.lblTOrdersPassword1 = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.lblTOrdersPassword1.FName = "lblTOrdersPassword1";
    $mod.Place(pas.PAT_u.frmMain.lblTOrdersPassword1.H,pas.PAT_u.frmMain.pnlTOrders1.H,'{"x": 76, "y": 41, "w": 145, "h": 13, "text": "Password: T00052715526143", "fontPx": 11, "fontName": "Roboto", "fontColor": 0, "bold": true, "underline": false}');
    pas.PAT_u.frmMain.btnTOrdersCancel1 = pas["Vcl.StdCtrls"].TButton.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.btnTOrdersCancel1.FName = "btnTOrdersCancel1";
    $mod.Place(pas.PAT_u.frmMain.btnTOrdersCancel1.H,pas.PAT_u.frmMain.pnlTOrders1.H,'{"x": 182, "y": 64, "w": 53, "h": 15, "text": "Cancel", "fontPx": 11, "fontName": "Roboto", "fontColor": 0, "bold": true, "underline": false}');
    pas.PAT_u.frmMain.btnTOrdersCancel1.OnClick = rtl.createCallback(pas.PAT_u.frmMain,"btnTOrdersCancel1Click");
    pas.PAT_u.frmMain.pnlTOrders1None = pas["Vcl.ExtCtrls"].TPanel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.pnlTOrders1None.FName = "pnlTOrders1None";
    $mod.Place(pas.PAT_u.frmMain.pnlTOrders1None.H,pas.PAT_u.frmMain.pnlTOrders1.H,'{"x": 0, "y": 0, "w": 233, "h": 80, "visible": false, "text": "No order", "color": 15790320, "fontPx": 30, "fontName": "Roboto", "fontColor": 32768, "bold": true, "underline": false}');
    pas.PAT_u.frmMain.pnlTDeliveries1 = pas["Vcl.ExtCtrls"].TPanel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.pnlTDeliveries1.FName = "pnlTDeliveries1";
    $mod.Place(pas.PAT_u.frmMain.pnlTDeliveries1.H,pas.PAT_u.frmMain.tsTransactions.H,'{"x": 275, "y": 244, "w": 239, "h": 80, "hint": "Click to view product"}');
    pas.PAT_u.frmMain.pnlTDeliveries1.OnClick = rtl.createCallback(pas.PAT_u.frmMain,"pnlTDeliveries1Click");
    pas.PAT_u.frmMain.lblTDeliveriesName1 = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.lblTDeliveriesName1.FName = "lblTDeliveriesName1";
    $mod.Place(pas.PAT_u.frmMain.lblTDeliveriesName1.H,pas.PAT_u.frmMain.pnlTDeliveries1.H,'{"x": 3, "y": 2, "w": 230, "h": 14, "hint": "Click to view product", "wrap": true, "autosize": false, "text": "Name: Handmade African-Inspired Throw Pillow", "fontPx": 11, "fontName": "Roboto", "fontC' + 'olor": 0, "bold": true, "underline": false}');
    pas.PAT_u.frmMain.lblTDeliveriesName1.OnClick = rtl.createCallback(pas.PAT_u.frmMain,"lblTDeliveriesName1Click");
    pas.PAT_u.frmMain.lblTDeliveriesPrice1 = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.lblTDeliveriesPrice1.FName = "lblTDeliveriesPrice1";
    $mod.Place(pas.PAT_u.frmMain.lblTDeliveriesPrice1.H,pas.PAT_u.frmMain.pnlTDeliveries1.H,'{"x": 3, "y": 24, "w": 29, "h": 13, "hint": "Price you get paid when Product is delivered", "text": "Price:", "fontPx": 11, "fontName": "Roboto", "fontColor": 0, "bold": true, "underline": false}');
    pas.PAT_u.frmMain.lblTDeliveriesDate1 = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.lblTDeliveriesDate1.FName = "lblTDeliveriesDate1";
    $mod.Place(pas.PAT_u.frmMain.lblTDeliveriesDate1.H,pas.PAT_u.frmMain.pnlTDeliveries1.H,'{"x": 3, "y": 35, "w": 67, "h": 13, "text": "Date ordered:", "fontPx": 11, "fontName": "Roboto", "fontColor": 0, "bold": true, "underline": false}');
    pas.PAT_u.frmMain.lblTDeliveriesBuyer1 = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.lblTDeliveriesBuyer1.FName = "lblTDeliveriesBuyer1";
    $mod.Place(pas.PAT_u.frmMain.lblTDeliveriesBuyer1.H,pas.PAT_u.frmMain.pnlTDeliveries1.H,'{"x": 3, "y": 13, "w": 32, "h": 13, "text": "Buyer:", "fontPx": 11, "fontName": "Roboto", "fontColor": 0, "bold": true, "underline": false}');
    pas.PAT_u.frmMain.lblTDeliveriesContact1 = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.lblTDeliveriesContact1.FName = "lblTDeliveriesContact1";
    $mod.Place(pas.PAT_u.frmMain.lblTDeliveriesContact1.H,pas.PAT_u.frmMain.pnlTDeliveries1.H,'{"x": 3, "y": 46, "w": 43, "h": 13, "hint": "The buyer\\u0027s Phone Number", "text": "Number:", "fontPx": 11, "fontName": "Roboto", "fontColor": 0, "bold": true, "underline": false}');
    pas.PAT_u.frmMain.edtDeliveriesPassword1 = pas["Vcl.StdCtrls"].TEdit.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.edtDeliveriesPassword1.FName = "edtDeliveriesPassword1";
    $mod.Place(pas.PAT_u.frmMain.edtDeliveriesPassword1.H,pas.PAT_u.frmMain.pnlTDeliveries1.H,'{"x": 1, "y": 58, "w": 136, "h": 19, "textHint": "Transaction password", "hint": "Password to confirm that the buyer received his product", "autosize": false, "fontPx": 12, "fontName": "Roboto", "font' + 'Color": 0, "bold": false, "underline": false}');
    pas.PAT_u.frmMain.edtDeliveriesPassword1.OnKeyDown = rtl.createCallback(pas.PAT_u.frmMain,"edtDeliveriesPassword1KeyDown");
    pas.PAT_u.frmMain.btnDeliveriesConfirm1 = pas["Vcl.StdCtrls"].TButton.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.btnDeliveriesConfirm1.FName = "btnDeliveriesConfirm1";
    $mod.Place(pas.PAT_u.frmMain.btnDeliveriesConfirm1.H,pas.PAT_u.frmMain.pnlTDeliveries1.H,'{"x": 171, "y": 45, "w": 67, "h": 34, "wrap": true, "text": "Confirm transaction", "fontPx": 12, "fontName": "Roboto", "fontColor": 0, "bold": true, "underline": false}');
    pas.PAT_u.frmMain.btnDeliveriesConfirm1.OnClick = rtl.createCallback(pas.PAT_u.frmMain,"btnDeliveriesConfirm1Click");
    pas.PAT_u.frmMain.pnlTDeliveries1None = pas["Vcl.ExtCtrls"].TPanel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.pnlTDeliveries1None.FName = "pnlTDeliveries1None";
    $mod.Place(pas.PAT_u.frmMain.pnlTDeliveries1None.H,pas.PAT_u.frmMain.pnlTDeliveries1.H,'{"x": 0, "y": 0, "w": 239, "h": 80, "visible": false, "text": "No Delivery", "color": 15790320, "fontPx": 29, "fontName": "Roboto", "fontColor": 255, "bold": true, "underline": false}');
    pas.PAT_u.frmMain.pnlTDeliveries2 = pas["Vcl.ExtCtrls"].TPanel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.pnlTDeliveries2.FName = "pnlTDeliveries2";
    $mod.Place(pas.PAT_u.frmMain.pnlTDeliveries2.H,pas.PAT_u.frmMain.tsTransactions.H,'{"x": 275, "y": 328, "w": 239, "h": 80, "hint": "Click to view product"}');
    pas.PAT_u.frmMain.pnlTDeliveries2.OnClick = rtl.createCallback(pas.PAT_u.frmMain,"pnlTDeliveries2Click");
    pas.PAT_u.frmMain.lblTDeliveriesName2 = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.lblTDeliveriesName2.FName = "lblTDeliveriesName2";
    $mod.Place(pas.PAT_u.frmMain.lblTDeliveriesName2.H,pas.PAT_u.frmMain.pnlTDeliveries2.H,'{"x": 3, "y": 2, "w": 230, "h": 14, "hint": "Click to view product", "wrap": true, "autosize": false, "text": "Name: Handmade African-Inspired Throw Pillow", "fontPx": 11, "fontName": "Roboto", "fontC' + 'olor": 0, "bold": true, "underline": false}');
    pas.PAT_u.frmMain.lblTDeliveriesName2.OnClick = rtl.createCallback(pas.PAT_u.frmMain,"lblTDeliveriesName2Click");
    pas.PAT_u.frmMain.lblTDeliveriesPrice2 = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.lblTDeliveriesPrice2.FName = "lblTDeliveriesPrice2";
    $mod.Place(pas.PAT_u.frmMain.lblTDeliveriesPrice2.H,pas.PAT_u.frmMain.pnlTDeliveries2.H,'{"x": 3, "y": 24, "w": 29, "h": 13, "hint": "Price you get paid when Product is delivered", "text": "Price:", "fontPx": 11, "fontName": "Roboto", "fontColor": 0, "bold": true, "underline": false}');
    pas.PAT_u.frmMain.lblTDeliveriesDate2 = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.lblTDeliveriesDate2.FName = "lblTDeliveriesDate2";
    $mod.Place(pas.PAT_u.frmMain.lblTDeliveriesDate2.H,pas.PAT_u.frmMain.pnlTDeliveries2.H,'{"x": 3, "y": 35, "w": 67, "h": 13, "text": "Date ordered:", "fontPx": 11, "fontName": "Roboto", "fontColor": 0, "bold": true, "underline": false}');
    pas.PAT_u.frmMain.lblTDeliveriesBuyer2 = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.lblTDeliveriesBuyer2.FName = "lblTDeliveriesBuyer2";
    $mod.Place(pas.PAT_u.frmMain.lblTDeliveriesBuyer2.H,pas.PAT_u.frmMain.pnlTDeliveries2.H,'{"x": 3, "y": 13, "w": 32, "h": 13, "text": "Buyer:", "fontPx": 11, "fontName": "Roboto", "fontColor": 0, "bold": true, "underline": false}');
    pas.PAT_u.frmMain.lblTDeliveriesContact2 = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.lblTDeliveriesContact2.FName = "lblTDeliveriesContact2";
    $mod.Place(pas.PAT_u.frmMain.lblTDeliveriesContact2.H,pas.PAT_u.frmMain.pnlTDeliveries2.H,'{"x": 3, "y": 46, "w": 43, "h": 13, "hint": "The buyer\\u0027s Phone Number", "text": "Number:", "fontPx": 11, "fontName": "Roboto", "fontColor": 0, "bold": true, "underline": false}');
    pas.PAT_u.frmMain.edtDeliveriesPassword2 = pas["Vcl.StdCtrls"].TEdit.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.edtDeliveriesPassword2.FName = "edtDeliveriesPassword2";
    $mod.Place(pas.PAT_u.frmMain.edtDeliveriesPassword2.H,pas.PAT_u.frmMain.pnlTDeliveries2.H,'{"x": 1, "y": 58, "w": 136, "h": 19, "textHint": "Transaction password", "hint": "Password to confirm that the buyer received his product", "autosize": false, "fontPx": 12, "fontName": "Roboto", "font' + 'Color": 0, "bold": false, "underline": false}');
    pas.PAT_u.frmMain.edtDeliveriesPassword2.OnKeyDown = rtl.createCallback(pas.PAT_u.frmMain,"edtDeliveriesPassword2KeyDown");
    pas.PAT_u.frmMain.btnDeliveriesConfirm2 = pas["Vcl.StdCtrls"].TButton.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.btnDeliveriesConfirm2.FName = "btnDeliveriesConfirm2";
    $mod.Place(pas.PAT_u.frmMain.btnDeliveriesConfirm2.H,pas.PAT_u.frmMain.pnlTDeliveries2.H,'{"x": 171, "y": 45, "w": 67, "h": 34, "wrap": true, "text": "Confirm transaction", "fontPx": 12, "fontName": "Roboto", "fontColor": 0, "bold": true, "underline": false}');
    pas.PAT_u.frmMain.btnDeliveriesConfirm2.OnClick = rtl.createCallback(pas.PAT_u.frmMain,"btnDeliveriesConfirm2Click");
    pas.PAT_u.frmMain.pnlTDeliveries2None = pas["Vcl.ExtCtrls"].TPanel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.pnlTDeliveries2None.FName = "pnlTDeliveries2None";
    $mod.Place(pas.PAT_u.frmMain.pnlTDeliveries2None.H,pas.PAT_u.frmMain.pnlTDeliveries2.H,'{"x": 0, "y": 0, "w": 239, "h": 80, "visible": false, "text": "No Delivery", "color": 15790320, "fontPx": 29, "fontName": "Roboto", "fontColor": 255, "bold": true, "underline": false}');
    pas.PAT_u.frmMain.pnlTDeliveries3 = pas["Vcl.ExtCtrls"].TPanel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.pnlTDeliveries3.FName = "pnlTDeliveries3";
    $mod.Place(pas.PAT_u.frmMain.pnlTDeliveries3.H,pas.PAT_u.frmMain.tsTransactions.H,'{"x": 275, "y": 411, "w": 239, "h": 80, "hint": "Click to view product"}');
    pas.PAT_u.frmMain.pnlTDeliveries3.OnClick = rtl.createCallback(pas.PAT_u.frmMain,"pnlTDeliveries3Click");
    pas.PAT_u.frmMain.lblTDeliveriesName3 = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.lblTDeliveriesName3.FName = "lblTDeliveriesName3";
    $mod.Place(pas.PAT_u.frmMain.lblTDeliveriesName3.H,pas.PAT_u.frmMain.pnlTDeliveries3.H,'{"x": 3, "y": 2, "w": 230, "h": 14, "hint": "Click to view product", "wrap": true, "autosize": false, "text": "Name: Handmade African-Inspired Throw Pillow", "fontPx": 11, "fontName": "Roboto", "fontC' + 'olor": 0, "bold": true, "underline": false}');
    pas.PAT_u.frmMain.lblTDeliveriesName3.OnClick = rtl.createCallback(pas.PAT_u.frmMain,"lblTDeliveriesName3Click");
    pas.PAT_u.frmMain.lblTDeliveriesPrice3 = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.lblTDeliveriesPrice3.FName = "lblTDeliveriesPrice3";
    $mod.Place(pas.PAT_u.frmMain.lblTDeliveriesPrice3.H,pas.PAT_u.frmMain.pnlTDeliveries3.H,'{"x": 3, "y": 24, "w": 29, "h": 13, "hint": "Price you get paid when Product is delivered", "text": "Price:", "fontPx": 11, "fontName": "Roboto", "fontColor": 0, "bold": true, "underline": false}');
    pas.PAT_u.frmMain.lblTDeliveriesDate3 = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.lblTDeliveriesDate3.FName = "lblTDeliveriesDate3";
    $mod.Place(pas.PAT_u.frmMain.lblTDeliveriesDate3.H,pas.PAT_u.frmMain.pnlTDeliveries3.H,'{"x": 3, "y": 35, "w": 67, "h": 13, "text": "Date ordered:", "fontPx": 11, "fontName": "Roboto", "fontColor": 0, "bold": true, "underline": false}');
    pas.PAT_u.frmMain.lblTDeliveriesBuyer3 = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.lblTDeliveriesBuyer3.FName = "lblTDeliveriesBuyer3";
    $mod.Place(pas.PAT_u.frmMain.lblTDeliveriesBuyer3.H,pas.PAT_u.frmMain.pnlTDeliveries3.H,'{"x": 3, "y": 13, "w": 32, "h": 13, "text": "Buyer:", "fontPx": 11, "fontName": "Roboto", "fontColor": 0, "bold": true, "underline": false}');
    pas.PAT_u.frmMain.lblTDeliveriesContact3 = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.lblTDeliveriesContact3.FName = "lblTDeliveriesContact3";
    $mod.Place(pas.PAT_u.frmMain.lblTDeliveriesContact3.H,pas.PAT_u.frmMain.pnlTDeliveries3.H,'{"x": 3, "y": 46, "w": 43, "h": 13, "hint": "The buyer\\u0027s Phone Number", "text": "Number:", "fontPx": 11, "fontName": "Roboto", "fontColor": 0, "bold": true, "underline": false}');
    pas.PAT_u.frmMain.edtDeliveriesPassword3 = pas["Vcl.StdCtrls"].TEdit.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.edtDeliveriesPassword3.FName = "edtDeliveriesPassword3";
    $mod.Place(pas.PAT_u.frmMain.edtDeliveriesPassword3.H,pas.PAT_u.frmMain.pnlTDeliveries3.H,'{"x": 1, "y": 58, "w": 136, "h": 19, "textHint": "Transaction password", "hint": "Password to confirm that the buyer received his product", "autosize": false, "fontPx": 12, "fontName": "Roboto", "font' + 'Color": 0, "bold": false, "underline": false}');
    pas.PAT_u.frmMain.edtDeliveriesPassword3.OnKeyDown = rtl.createCallback(pas.PAT_u.frmMain,"edtDeliveriesPassword3KeyDown");
    pas.PAT_u.frmMain.btnDeliveriesConfirm3 = pas["Vcl.StdCtrls"].TButton.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.btnDeliveriesConfirm3.FName = "btnDeliveriesConfirm3";
    $mod.Place(pas.PAT_u.frmMain.btnDeliveriesConfirm3.H,pas.PAT_u.frmMain.pnlTDeliveries3.H,'{"x": 171, "y": 45, "w": 67, "h": 34, "wrap": true, "text": "Confirm transaction", "fontPx": 12, "fontName": "Roboto", "fontColor": 0, "bold": true, "underline": false}');
    pas.PAT_u.frmMain.btnDeliveriesConfirm3.OnClick = rtl.createCallback(pas.PAT_u.frmMain,"btnDeliveriesConfirm3Click");
    pas.PAT_u.frmMain.pnlTDeliveries3None = pas["Vcl.ExtCtrls"].TPanel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.pnlTDeliveries3None.FName = "pnlTDeliveries3None";
    $mod.Place(pas.PAT_u.frmMain.pnlTDeliveries3None.H,pas.PAT_u.frmMain.pnlTDeliveries3.H,'{"x": 0, "y": 0, "w": 239, "h": 80, "visible": false, "text": "No Delivery", "color": 15790320, "fontPx": 29, "fontName": "Roboto", "fontColor": 255, "bold": true, "underline": false}');
    pas.PAT_u.frmMain.pnlTTransaction2 = pas["Vcl.ExtCtrls"].TPanel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.pnlTTransaction2.FName = "pnlTTransaction2";
    $mod.Place(pas.PAT_u.frmMain.pnlTTransaction2.H,pas.PAT_u.frmMain.tsTransactions.H,'{"x": 526, "y": 328, "w": 232, "h": 80}');
    pas.PAT_u.frmMain.lblTTransactionOrdered2 = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.lblTTransactionOrdered2.FName = "lblTTransactionOrdered2";
    $mod.Place(pas.PAT_u.frmMain.lblTTransactionOrdered2.H,pas.PAT_u.frmMain.pnlTTransaction2.H,'{"x": 3, "y": 55, "w": 67, "h": 13, "text": "Date ordered:", "fontPx": 11, "fontName": "Roboto", "fontColor": 0, "bold": true, "underline": false}');
    pas.PAT_u.frmMain.lblTTransactionBuyer2 = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.lblTTransactionBuyer2.FName = "lblTTransactionBuyer2";
    $mod.Place(pas.PAT_u.frmMain.lblTTransactionBuyer2.H,pas.PAT_u.frmMain.pnlTTransaction2.H,'{"x": 3, "y": 35, "w": 32, "h": 13, "hint": "Price you get paid when Product is delivered", "text": "Buyer:", "fontPx": 11, "fontName": "Roboto", "fontColor": 0, "bold": true, "underline": false}');
    pas.PAT_u.frmMain.lblTTransactionSeller2 = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.lblTTransactionSeller2.FName = "lblTTransactionSeller2";
    $mod.Place(pas.PAT_u.frmMain.lblTTransactionSeller2.H,pas.PAT_u.frmMain.pnlTTransaction2.H,'{"x": 3, "y": 25, "w": 32, "h": 13, "text": "Seller:", "fontPx": 11, "fontName": "Roboto", "fontColor": 0, "bold": true, "underline": false}');
    pas.PAT_u.frmMain.lblTTransactionName2 = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.lblTTransactionName2.FName = "lblTTransactionName2";
    $mod.Place(pas.PAT_u.frmMain.lblTTransactionName2.H,pas.PAT_u.frmMain.pnlTTransaction2.H,'{"x": 3, "y": 1, "w": 174, "h": 27, "wrap": true, "autosize": false, "text": "Name: Handmade African-Inspired Throw Pillow", "fontPx": 11, "fontName": "Roboto", "fontColor": 0, "bold": true, "underlin' + 'e": false}');
    pas.PAT_u.frmMain.lblTTransactionsDelivered2 = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.lblTTransactionsDelivered2.FName = "lblTTransactionsDelivered2";
    $mod.Place(pas.PAT_u.frmMain.lblTTransactionsDelivered2.H,pas.PAT_u.frmMain.pnlTTransaction2.H,'{"x": 3, "y": 66, "w": 76, "h": 13, "text": "Date Delivered:", "fontPx": 11, "fontName": "Roboto", "fontColor": 0, "bold": true, "underline": false}');
    pas.PAT_u.frmMain.lblTTransactionType2 = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.lblTTransactionType2.FName = "lblTTransactionType2";
    $mod.Place(pas.PAT_u.frmMain.lblTTransactionType2.H,pas.PAT_u.frmMain.pnlTTransaction2.H,'{"x": 180, "y": 3, "w": 48, "h": 15, "text": "Delivery", "fontPx": 13, "fontName": "Roboto", "fontColor": 32768, "bold": true, "underline": false}');
    pas.PAT_u.frmMain.lblTTransactionPrice2 = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.lblTTransactionPrice2.FName = "lblTTransactionPrice2";
    $mod.Place(pas.PAT_u.frmMain.lblTTransactionPrice2.H,pas.PAT_u.frmMain.pnlTTransaction2.H,'{"x": 3, "y": 45, "w": 32, "h": 13, "hint": "Price you get paid when Product is delivered", "text": "Price: ", "fontPx": 11, "fontName": "Roboto", "fontColor": 0, "bold": true, "underline": false}');
    pas.PAT_u.frmMain.pnlTTransactions2None = pas["Vcl.ExtCtrls"].TPanel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.pnlTTransactions2None.FName = "pnlTTransactions2None";
    $mod.Place(pas.PAT_u.frmMain.pnlTTransactions2None.H,pas.PAT_u.frmMain.pnlTTransaction2.H,'{"x": 0, "y": 0, "w": 232, "h": 80, "visible": false, "text": "No Transaction", "color": 15790320, "fontPx": 29, "fontName": "Roboto", "fontColor": 16711680, "bold": true, "underline": false}');
    pas.PAT_u.frmMain.pnlTTransaction3 = pas["Vcl.ExtCtrls"].TPanel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.pnlTTransaction3.FName = "pnlTTransaction3";
    $mod.Place(pas.PAT_u.frmMain.pnlTTransaction3.H,pas.PAT_u.frmMain.tsTransactions.H,'{"x": 526, "y": 411, "w": 232, "h": 80}');
    pas.PAT_u.frmMain.lblTTransactionOrdered3 = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.lblTTransactionOrdered3.FName = "lblTTransactionOrdered3";
    $mod.Place(pas.PAT_u.frmMain.lblTTransactionOrdered3.H,pas.PAT_u.frmMain.pnlTTransaction3.H,'{"x": 3, "y": 55, "w": 67, "h": 13, "text": "Date ordered:", "fontPx": 11, "fontName": "Roboto", "fontColor": 0, "bold": true, "underline": false}');
    pas.PAT_u.frmMain.lblTTransactionBuyer3 = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.lblTTransactionBuyer3.FName = "lblTTransactionBuyer3";
    $mod.Place(pas.PAT_u.frmMain.lblTTransactionBuyer3.H,pas.PAT_u.frmMain.pnlTTransaction3.H,'{"x": 3, "y": 35, "w": 32, "h": 13, "hint": "Price you get paid when Product is delivered", "text": "Buyer:", "fontPx": 11, "fontName": "Roboto", "fontColor": 0, "bold": true, "underline": false}');
    pas.PAT_u.frmMain.lblTTransactionSeller3 = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.lblTTransactionSeller3.FName = "lblTTransactionSeller3";
    $mod.Place(pas.PAT_u.frmMain.lblTTransactionSeller3.H,pas.PAT_u.frmMain.pnlTTransaction3.H,'{"x": 3, "y": 25, "w": 32, "h": 13, "text": "Seller:", "fontPx": 11, "fontName": "Roboto", "fontColor": 0, "bold": true, "underline": false}');
    pas.PAT_u.frmMain.lblTTransactionName3 = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.lblTTransactionName3.FName = "lblTTransactionName3";
    $mod.Place(pas.PAT_u.frmMain.lblTTransactionName3.H,pas.PAT_u.frmMain.pnlTTransaction3.H,'{"x": 3, "y": 1, "w": 174, "h": 27, "wrap": true, "autosize": false, "text": "Name: Handmade African-Inspired Throw Pillow", "fontPx": 11, "fontName": "Roboto", "fontColor": 0, "bold": true, "underlin' + 'e": false}');
    pas.PAT_u.frmMain.lblTTransactionsDelivered3 = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.lblTTransactionsDelivered3.FName = "lblTTransactionsDelivered3";
    $mod.Place(pas.PAT_u.frmMain.lblTTransactionsDelivered3.H,pas.PAT_u.frmMain.pnlTTransaction3.H,'{"x": 3, "y": 66, "w": 76, "h": 13, "text": "Date Delivered:", "fontPx": 11, "fontName": "Roboto", "fontColor": 0, "bold": true, "underline": false}');
    pas.PAT_u.frmMain.lblTTransactionType3 = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.lblTTransactionType3.FName = "lblTTransactionType3";
    $mod.Place(pas.PAT_u.frmMain.lblTTransactionType3.H,pas.PAT_u.frmMain.pnlTTransaction3.H,'{"x": 180, "y": 3, "w": 48, "h": 15, "text": "Delivery", "fontPx": 13, "fontName": "Roboto", "fontColor": 32768, "bold": true, "underline": false}');
    pas.PAT_u.frmMain.lblTTransactionPrice3 = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.lblTTransactionPrice3.FName = "lblTTransactionPrice3";
    $mod.Place(pas.PAT_u.frmMain.lblTTransactionPrice3.H,pas.PAT_u.frmMain.pnlTTransaction3.H,'{"x": 3, "y": 45, "w": 32, "h": 13, "hint": "Price you get paid when Product is delivered", "text": "Price: ", "fontPx": 11, "fontName": "Roboto", "fontColor": 0, "bold": true, "underline": false}');
    pas.PAT_u.frmMain.pnlTTransactions3None = pas["Vcl.ExtCtrls"].TPanel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.pnlTTransactions3None.FName = "pnlTTransactions3None";
    $mod.Place(pas.PAT_u.frmMain.pnlTTransactions3None.H,pas.PAT_u.frmMain.pnlTTransaction3.H,'{"x": 0, "y": 0, "w": 232, "h": 80, "visible": false, "text": "No Transaction", "color": 15790320, "fontPx": 29, "fontName": "Roboto", "fontColor": 16711680, "bold": true, "underline": false}');
    pas.PAT_u.frmMain.pnlTOrders2 = pas["Vcl.ExtCtrls"].TPanel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.pnlTOrders2.FName = "pnlTOrders2";
    $mod.Place(pas.PAT_u.frmMain.pnlTOrders2.H,pas.PAT_u.frmMain.tsTransactions.H,'{"x": 31, "y": 328, "w": 233, "h": 80, "hint": "Click to view product"}');
    pas.PAT_u.frmMain.pnlTOrders2.OnClick = rtl.createCallback(pas.PAT_u.frmMain,"pnlTOrders2Click");
    pas.PAT_u.frmMain.imgTOrdersLogo2 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.imgTOrdersLogo2.FName = "imgTOrdersLogo2";
    $mod.Place(pas.PAT_u.frmMain.imgTOrdersLogo2.H,pas.PAT_u.frmMain.pnlTOrders2.H,'{"x": 2, "y": 5, "w": 70, "h": 70, "stretch": true, "proportional": true, "center": true, "hint": "Click to view product"}');
    pas.PAT_u.frmMain.imgTOrdersLogo2.OnClick = rtl.createCallback(pas.PAT_u.frmMain,"imgTOrdersLogo2Click");
    pas.PAT_u.frmMain.lblTOrdersName2 = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.lblTOrdersName2.FName = "lblTOrdersName2";
    $mod.Place(pas.PAT_u.frmMain.lblTOrdersName2.H,pas.PAT_u.frmMain.pnlTOrders2.H,'{"x": 76, "y": 5, "w": 149, "h": 26, "hint": "Click to view product", "wrap": true, "autosize": false, "text": "Name: Handmade African-Inspired Throw Pillow", "fontPx": 11, "fontName": "Roboto", "font' + 'Color": 0, "bold": true, "underline": false}');
    pas.PAT_u.frmMain.lblTOrdersName2.OnClick = rtl.createCallback(pas.PAT_u.frmMain,"lblTOrdersName2Click");
    pas.PAT_u.frmMain.lblTOrdersPrice2 = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.lblTOrdersPrice2.FName = "lblTOrdersPrice2";
    $mod.Place(pas.PAT_u.frmMain.lblTOrdersPrice2.H,pas.PAT_u.frmMain.pnlTOrders2.H,'{"x": 76, "y": 65, "w": 92, "h": 13, "hint": "Price you pay when you receive product", "text": "Price: 13005 coins", "fontPx": 11, "fontName": "Roboto", "fontColor": 0, "bold": true, "underline": fals' + "e}");
    pas.PAT_u.frmMain.lblTOrdersDate2 = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.lblTOrdersDate2.FName = "lblTOrdersDate2";
    $mod.Place(pas.PAT_u.frmMain.lblTOrdersDate2.H,pas.PAT_u.frmMain.pnlTOrders2.H,'{"x": 76, "y": 53, "w": 144, "h": 13, "text": "Date ordered: 28 March 2023", "fontPx": 11, "fontName": "Roboto", "fontColor": 0, "bold": true, "underline": false}');
    pas.PAT_u.frmMain.lblTOrdersSeller2 = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.lblTOrdersSeller2.FName = "lblTOrdersSeller2";
    $mod.Place(pas.PAT_u.frmMain.lblTOrdersSeller2.H,pas.PAT_u.frmMain.pnlTOrders2.H,'{"x": 76, "y": 30, "w": 32, "h": 13, "text": "Seller:", "fontPx": 11, "fontName": "Roboto", "fontColor": 0, "bold": true, "underline": false}');
    pas.PAT_u.frmMain.lblTOrdersPassword2 = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.lblTOrdersPassword2.FName = "lblTOrdersPassword2";
    $mod.Place(pas.PAT_u.frmMain.lblTOrdersPassword2.H,pas.PAT_u.frmMain.pnlTOrders2.H,'{"x": 76, "y": 41, "w": 145, "h": 13, "text": "Password: T00052715526143", "fontPx": 11, "fontName": "Roboto", "fontColor": 0, "bold": true, "underline": false}');
    pas.PAT_u.frmMain.btnTOrdersCancel2 = pas["Vcl.StdCtrls"].TButton.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.btnTOrdersCancel2.FName = "btnTOrdersCancel2";
    $mod.Place(pas.PAT_u.frmMain.btnTOrdersCancel2.H,pas.PAT_u.frmMain.pnlTOrders2.H,'{"x": 182, "y": 64, "w": 53, "h": 15, "text": "Cancel", "fontPx": 11, "fontName": "Roboto", "fontColor": 0, "bold": true, "underline": false}');
    pas.PAT_u.frmMain.btnTOrdersCancel2.OnClick = rtl.createCallback(pas.PAT_u.frmMain,"btnTOrdersCancel2Click");
    pas.PAT_u.frmMain.pnlTOrders2None = pas["Vcl.ExtCtrls"].TPanel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.pnlTOrders2None.FName = "pnlTOrders2None";
    $mod.Place(pas.PAT_u.frmMain.pnlTOrders2None.H,pas.PAT_u.frmMain.pnlTOrders2.H,'{"x": 0, "y": 0, "w": 233, "h": 80, "visible": false, "text": "No order", "color": 15790320, "fontPx": 29, "fontName": "Roboto", "fontColor": 32768, "bold": true, "underline": false}');
    pas.PAT_u.frmMain.pnlTOrders3 = pas["Vcl.ExtCtrls"].TPanel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.pnlTOrders3.FName = "pnlTOrders3";
    $mod.Place(pas.PAT_u.frmMain.pnlTOrders3.H,pas.PAT_u.frmMain.tsTransactions.H,'{"x": 31, "y": 411, "w": 233, "h": 80, "hint": "Click to view product"}');
    pas.PAT_u.frmMain.pnlTOrders3.OnClick = rtl.createCallback(pas.PAT_u.frmMain,"pnlTOrders3Click");
    pas.PAT_u.frmMain.imgTOrdersLogo3 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.imgTOrdersLogo3.FName = "imgTOrdersLogo3";
    $mod.Place(pas.PAT_u.frmMain.imgTOrdersLogo3.H,pas.PAT_u.frmMain.pnlTOrders3.H,'{"x": 2, "y": 5, "w": 70, "h": 70, "stretch": true, "proportional": true, "center": true, "hint": "Click to view product"}');
    pas.PAT_u.frmMain.imgTOrdersLogo3.OnClick = rtl.createCallback(pas.PAT_u.frmMain,"imgTOrdersLogo3Click");
    pas.PAT_u.frmMain.lblTOrdersName3 = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.lblTOrdersName3.FName = "lblTOrdersName3";
    $mod.Place(pas.PAT_u.frmMain.lblTOrdersName3.H,pas.PAT_u.frmMain.pnlTOrders3.H,'{"x": 76, "y": 5, "w": 149, "h": 26, "hint": "Click to view product", "wrap": true, "autosize": false, "text": "Name: Handmade African-Inspired Throw Pillow", "fontPx": 11, "fontName": "Roboto", "font' + 'Color": 0, "bold": true, "underline": false}');
    pas.PAT_u.frmMain.lblTOrdersName3.OnClick = rtl.createCallback(pas.PAT_u.frmMain,"lblTOrdersName3Click");
    pas.PAT_u.frmMain.lblTOrdersPrice3 = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.lblTOrdersPrice3.FName = "lblTOrdersPrice3";
    $mod.Place(pas.PAT_u.frmMain.lblTOrdersPrice3.H,pas.PAT_u.frmMain.pnlTOrders3.H,'{"x": 76, "y": 65, "w": 92, "h": 13, "hint": "Price you pay when you receive product", "text": "Price: 13005 coins", "fontPx": 11, "fontName": "Roboto", "fontColor": 0, "bold": true, "underline": fals' + "e}");
    pas.PAT_u.frmMain.lblTOrdersDate3 = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.lblTOrdersDate3.FName = "lblTOrdersDate3";
    $mod.Place(pas.PAT_u.frmMain.lblTOrdersDate3.H,pas.PAT_u.frmMain.pnlTOrders3.H,'{"x": 76, "y": 53, "w": 144, "h": 13, "text": "Date ordered: 28 March 2023", "fontPx": 11, "fontName": "Roboto", "fontColor": 0, "bold": true, "underline": false}');
    pas.PAT_u.frmMain.lblTOrdersSeller3 = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.lblTOrdersSeller3.FName = "lblTOrdersSeller3";
    $mod.Place(pas.PAT_u.frmMain.lblTOrdersSeller3.H,pas.PAT_u.frmMain.pnlTOrders3.H,'{"x": 76, "y": 30, "w": 32, "h": 13, "text": "Seller:", "fontPx": 11, "fontName": "Roboto", "fontColor": 0, "bold": true, "underline": false}');
    pas.PAT_u.frmMain.lblTOrdersPassword3 = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.lblTOrdersPassword3.FName = "lblTOrdersPassword3";
    $mod.Place(pas.PAT_u.frmMain.lblTOrdersPassword3.H,pas.PAT_u.frmMain.pnlTOrders3.H,'{"x": 76, "y": 41, "w": 145, "h": 13, "text": "Password: T00052715526143", "fontPx": 11, "fontName": "Roboto", "fontColor": 0, "bold": true, "underline": false}');
    pas.PAT_u.frmMain.btnTOrdersCancel3 = pas["Vcl.StdCtrls"].TButton.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.btnTOrdersCancel3.FName = "btnTOrdersCancel3";
    $mod.Place(pas.PAT_u.frmMain.btnTOrdersCancel3.H,pas.PAT_u.frmMain.pnlTOrders3.H,'{"x": 182, "y": 64, "w": 53, "h": 15, "text": "Cancel", "fontPx": 11, "fontName": "Roboto", "fontColor": 0, "bold": true, "underline": false}');
    pas.PAT_u.frmMain.btnTOrdersCancel3.OnClick = rtl.createCallback(pas.PAT_u.frmMain,"btnTOrdersCancel3Click");
    pas.PAT_u.frmMain.pnlTOrders3None = pas["Vcl.ExtCtrls"].TPanel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.pnlTOrders3None.FName = "pnlTOrders3None";
    $mod.Place(pas.PAT_u.frmMain.pnlTOrders3None.H,pas.PAT_u.frmMain.pnlTOrders3.H,'{"x": 0, "y": 0, "w": 233, "h": 80, "visible": false, "text": "No order", "color": 15790320, "fontPx": 29, "fontName": "Roboto", "fontColor": 32768, "bold": true, "underline": false}');
    pas.PAT_u.frmMain.tsAdminWelcome = pas["Vcl.ComCtrls"].TTabSheet.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.tsAdminWelcome.FName = "tsAdminWelcome";
    $mod.Place(pas.PAT_u.frmMain.tsAdminWelcome.H,pas.PAT_u.frmMain.pcMain.H,'{"x": 4, "y": 24, "w": 905, "h": 562}');
    pas.PAT_u.frmMain.imgBGAdminWelcome = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.imgBGAdminWelcome.FName = "imgBGAdminWelcome";
    $mod.Place(pas.PAT_u.frmMain.imgBGAdminWelcome.H,pas.PAT_u.frmMain.tsAdminWelcome.H,'{"x": 0, "y": 0, "w": 804, "h": 553, "pic": "dfm_frmmain_imgbgadminwelcome", "stretch": true}');
    pas.PAT_u.frmMain.imgWAShop = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.imgWAShop.FName = "imgWAShop";
    $mod.Place(pas.PAT_u.frmMain.imgWAShop.H,pas.PAT_u.frmMain.tsAdminWelcome.H,'{"x": 276, "y": 250, "w": 260, "h": 66, "pic": "dfm_frmmain_imgwashop", "stretch": true, "proportional": true}');
    pas.PAT_u.frmMain.lblWAShop = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.lblWAShop.FName = "lblWAShop";
    $mod.Place(pas.PAT_u.frmMain.lblWAShop.H,pas.PAT_u.frmMain.tsAdminWelcome.H,'{"x": 276, "y": 250, "w": 260, "h": 66, "autosize": false, "text": "View Shop         ", "fontPx": 29, "fontName": "Roboto", "fontColor": 65280, "bold": true, "underline": false, "center": true, "layo' + 'ut": "tlCenter"}');
    pas.PAT_u.frmMain.lblWAShop.OnClick = rtl.createCallback(pas.PAT_u.frmMain,"lblWAShopClick");
    pas.PAT_u.frmMain.imgWAStats = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.imgWAStats.FName = "imgWAStats";
    $mod.Place(pas.PAT_u.frmMain.imgWAStats.H,pas.PAT_u.frmMain.tsAdminWelcome.H,'{"x": 276, "y": 335, "w": 260, "h": 66, "pic": "dfm_frmmain_imgwastats", "stretch": true, "proportional": true}');
    pas.PAT_u.frmMain.lblWAStats = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.lblWAStats.FName = "lblWAStats";
    $mod.Place(pas.PAT_u.frmMain.lblWAStats.H,pas.PAT_u.frmMain.tsAdminWelcome.H,'{"x": 276, "y": 335, "w": 260, "h": 66, "wrap": true, "autosize": false, "text": "   View            Statistics       ", "fontPx": 27, "fontName": "Roboto", "fontColor": 65280, "bold": true, "underlin' + 'e": false, "center": true, "layout": "tlCenter"}');
    pas.PAT_u.frmMain.lblWAStats.OnClick = rtl.createCallback(pas.PAT_u.frmMain,"lblWAStatsClick");
    pas.PAT_u.frmMain.lblWA = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.lblWA.FName = "lblWA";
    $mod.Place(pas.PAT_u.frmMain.lblWA.H,pas.PAT_u.frmMain.tsAdminWelcome.H,'{"x": 3, "y": 56, "w": 801, "h": 57, "autosize": false, "text": "Admin Page", "fontPx": 48, "fontName": "Roboto", "fontColor": 16711680, "bold": false, "underline": false, "center": true}');
    pas.PAT_u.frmMain.imgBack12 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.imgBack12.FName = "imgBack12";
    $mod.Place(pas.PAT_u.frmMain.imgBack12.H,pas.PAT_u.frmMain.tsAdminWelcome.H,'{"x": 3, "y": 3, "w": 110, "h": 36, "pic": "dfm_frmmain_imgback12", "stretch": true, "proportional": true}');
    pas.PAT_u.frmMain.imgBack12.OnClick = rtl.createCallback(pas.PAT_u.frmMain,"imgBack4Click");
    pas.PAT_u.frmMain.lblWABack = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.lblWABack.FName = "lblWABack";
    $mod.Place(pas.PAT_u.frmMain.lblWABack.H,pas.PAT_u.frmMain.tsAdminWelcome.H,'{"x": 3, "y": 0, "w": 110, "h": 42, "wrap": true, "autosize": false, "text": "Log out        ", "fontPx": 15, "fontName": "Roboto", "fontColor": 65280, "bold": true, "underline": false, "center": true' + ', "layout": "tlCenter"}');
    pas.PAT_u.frmMain.lblWABack.OnClick = rtl.createCallback(pas.PAT_u.frmMain,"lblWABackClick");
    pas.PAT_u.frmMain.tsAdminStats = pas["Vcl.ComCtrls"].TTabSheet.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.tsAdminStats.FName = "tsAdminStats";
    $mod.Place(pas.PAT_u.frmMain.tsAdminStats.H,pas.PAT_u.frmMain.pcMain.H,'{"x": 4, "y": 24, "w": 905, "h": 562}');
    pas.PAT_u.frmMain.imgASbg = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.imgASbg.FName = "imgASbg";
    $mod.Place(pas.PAT_u.frmMain.imgASbg.H,pas.PAT_u.frmMain.tsAdminStats.H,'{"x": 0, "y": 0, "w": 796, "h": 549, "pic": "dfm_frmmain_imgasbg", "stretch": true}');
    pas.PAT_u.frmMain.lblASView = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.lblASView.FName = "lblASView";
    $mod.Place(pas.PAT_u.frmMain.lblASView.H,pas.PAT_u.frmMain.tsAdminStats.H,'{"x": 304, "y": 48, "w": 186, "h": 33, "text": "View user stats", "fontPx": 27, "fontName": "Roboto", "fontColor": 32768, "bold": true, "underline": false}');
    pas.PAT_u.frmMain.imgBack13 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.imgBack13.FName = "imgBack13";
    $mod.Place(pas.PAT_u.frmMain.imgBack13.H,pas.PAT_u.frmMain.tsAdminStats.H,'{"x": 3, "y": 3, "w": 110, "h": 36, "pic": "dfm_frmmain_imgback13", "stretch": true, "proportional": true}');
    pas.PAT_u.frmMain.imgBack13.OnClick = rtl.createCallback(pas.PAT_u.frmMain,"imgBack13Click");
    pas.PAT_u.frmMain.cbxASCriteria = pas["Vcl.StdCtrls"].TComboBox.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.cbxASCriteria.FName = "cbxASCriteria";
    $mod.Place(pas.PAT_u.frmMain.cbxASCriteria.H,pas.PAT_u.frmMain.tsAdminStats.H,'{"x": 256, "y": 87, "w": 273, "h": 27, "items": ["View all Users", "View all Products", "View all transactions", "Best earning products"], "textValue": "<Choose criteria>"}');
    pas.PAT_u.frmMain.cbxASCriteria.OnClick = rtl.createCallback(pas.PAT_u.frmMain,"cbxASCriteriaClick");
    pas.PAT_u.frmMain.dbgrdPASStats = pas["Vcl.DBGrids"].TDBGrid.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.dbgrdPASStats.FName = "dbgrdPASStats";
    $mod.Place(pas.PAT_u.frmMain.dbgrdPASStats.H,pas.PAT_u.frmMain.tsAdminStats.H,'{"x": 27, "y": 120, "w": 750, "h": 409, "readonly": true, "fontPx": 13, "fontName": "Roboto", "fontColor": 0, "bold": false, "underline": false}');
    pas.PAT_u.frmMain.dsMain = pas["Data.DB"].TDataSource.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.dsMain.FName = "dsMain";
    pas.PAT_u.frmMain.qryMain = pas["Data.Win.ADODB"].TADOQuery.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.qryMain.FName = "qryMain";
    pas.PAT_u.frmMain.dlgOPItemLogo = pas["Vcl.ExtDlgs"].TOpenPictureDialog.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.dlgOPItemLogo.FName = "dlgOPItemLogo";
    pas.PAT_u.frmMain.adoMain = pas["Data.Win.ADODB"].TADOTable.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.adoMain.FName = "adoMain";
    pas.PAT_u.frmMain.tmrReEnabled = pas["Vcl.ExtCtrls"].TTimer.$create("Create$1",[pas.PAT_u.frmMain]);
    pas.PAT_u.frmMain.tmrReEnabled.FName = "tmrReEnabled";
    pas.PAT_u.frmMain.tmrReEnabled.Interval = 200;
    pas.PAT_u.frmMain.tmrReEnabled.OnTimer = rtl.createCallback(pas.PAT_u.frmMain,"tmrReEnabledTimer");
    pas.ReviewProducts_u.frmReviewProduct = pas.ReviewProducts_u.TfrmReviewProduct.$create("Create$1",[null]);
    pas.ReviewProducts_u.frmReviewProduct.FName = "frmReviewProduct";
    $mod.Init(pas.ReviewProducts_u.frmReviewProduct.H,'{"w": 356, "h": 280, "text": "frmReviewProduct", "color": 15790320, "fontPx": 11, "fontName": "Tahoma"}');
    pas.ReviewProducts_u.frmReviewProduct.OnActivate = rtl.createCallback(pas.ReviewProducts_u.frmReviewProduct,"FormActivate");
    pas.ReviewProducts_u.frmReviewProduct.OnShow = rtl.createCallback(pas.ReviewProducts_u.frmReviewProduct,"FormShow");
    pas.ReviewProducts_u.frmReviewProduct.OnMouseEnter = rtl.createCallback(pas.ReviewProducts_u.frmReviewProduct,"FormMouseEnter");
    pas.ReviewProducts_u.frmReviewProduct.lblReviewsName = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.ReviewProducts_u.frmReviewProduct]);
    pas.ReviewProducts_u.frmReviewProduct.lblReviewsName.FName = "lblReviewsName";
    $mod.Place(pas.ReviewProducts_u.frmReviewProduct.lblReviewsName.H,pas.ReviewProducts_u.frmReviewProduct.H,'{"x": -5, "y": 8, "w": 361, "h": 19, "autosize": false, "text": "<Product Name>", "fontPx": 16, "fontName": "Roboto", "fontColor": 0, "bold": true, "underline": false, "center": true}');
    pas.ReviewProducts_u.frmReviewProduct.imgReviewScore = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.ReviewProducts_u.frmReviewProduct]);
    pas.ReviewProducts_u.frmReviewProduct.imgReviewScore.FName = "imgReviewScore";
    $mod.Place(pas.ReviewProducts_u.frmReviewProduct.imgReviewScore.H,pas.ReviewProducts_u.frmReviewProduct.H,'{"x": 35, "y": 41, "w": 289, "h": 57, "pic": "dfm_frmreviewproduct_imgreviewscore", "stretch": true, "proportional": true}');
    pas.ReviewProducts_u.frmReviewProduct.imgReviewScore.OnMouseLeave = rtl.createCallback(pas.ReviewProducts_u.frmReviewProduct,"imgReviewScoreMouseLeave");
    pas.ReviewProducts_u.frmReviewProduct.imgReview1Star = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.ReviewProducts_u.frmReviewProduct]);
    pas.ReviewProducts_u.frmReviewProduct.imgReview1Star.FName = "imgReview1Star";
    $mod.Place(pas.ReviewProducts_u.frmReviewProduct.imgReview1Star.H,pas.ReviewProducts_u.frmReviewProduct.H,'{"x": 41, "y": 46, "w": 48, "h": 49, "hint": "Click to select rating", "showHint": true}');
    pas.ReviewProducts_u.frmReviewProduct.imgReview1Star.OnClick = rtl.createCallback(pas.ReviewProducts_u.frmReviewProduct,"imgReview1StarClick");
    pas.ReviewProducts_u.frmReviewProduct.imgReview1Star.OnMouseEnter = rtl.createCallback(pas.ReviewProducts_u.frmReviewProduct,"imgReview1StarMouseEnter");
    pas.ReviewProducts_u.frmReviewProduct.imgReview2Star = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.ReviewProducts_u.frmReviewProduct]);
    pas.ReviewProducts_u.frmReviewProduct.imgReview2Star.FName = "imgReview2Star";
    $mod.Place(pas.ReviewProducts_u.frmReviewProduct.imgReview2Star.H,pas.ReviewProducts_u.frmReviewProduct.H,'{"x": 100, "y": 46, "w": 48, "h": 49, "hint": "Click to select rating", "showHint": true}');
    pas.ReviewProducts_u.frmReviewProduct.imgReview2Star.OnClick = rtl.createCallback(pas.ReviewProducts_u.frmReviewProduct,"imgReview2StarClick");
    pas.ReviewProducts_u.frmReviewProduct.imgReview2Star.OnMouseEnter = rtl.createCallback(pas.ReviewProducts_u.frmReviewProduct,"imgReview2StarMouseEnter");
    pas.ReviewProducts_u.frmReviewProduct.imgReview3Star = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.ReviewProducts_u.frmReviewProduct]);
    pas.ReviewProducts_u.frmReviewProduct.imgReview3Star.FName = "imgReview3Star";
    $mod.Place(pas.ReviewProducts_u.frmReviewProduct.imgReview3Star.H,pas.ReviewProducts_u.frmReviewProduct.H,'{"x": 158, "y": 46, "w": 48, "h": 49, "hint": "Click to select rating", "showHint": true}');
    pas.ReviewProducts_u.frmReviewProduct.imgReview3Star.OnClick = rtl.createCallback(pas.ReviewProducts_u.frmReviewProduct,"imgReview3StarClick");
    pas.ReviewProducts_u.frmReviewProduct.imgReview3Star.OnMouseEnter = rtl.createCallback(pas.ReviewProducts_u.frmReviewProduct,"imgReview3StarMouseEnter");
    pas.ReviewProducts_u.frmReviewProduct.imgReview4Star = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.ReviewProducts_u.frmReviewProduct]);
    pas.ReviewProducts_u.frmReviewProduct.imgReview4Star.FName = "imgReview4Star";
    $mod.Place(pas.ReviewProducts_u.frmReviewProduct.imgReview4Star.H,pas.ReviewProducts_u.frmReviewProduct.H,'{"x": 214, "y": 46, "w": 48, "h": 49, "hint": "Click to select rating", "showHint": true}');
    pas.ReviewProducts_u.frmReviewProduct.imgReview4Star.OnClick = rtl.createCallback(pas.ReviewProducts_u.frmReviewProduct,"imgReview4StarClick");
    pas.ReviewProducts_u.frmReviewProduct.imgReview4Star.OnMouseEnter = rtl.createCallback(pas.ReviewProducts_u.frmReviewProduct,"imgReview4StarMouseEnter");
    pas.ReviewProducts_u.frmReviewProduct.imgReview5Star = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.ReviewProducts_u.frmReviewProduct]);
    pas.ReviewProducts_u.frmReviewProduct.imgReview5Star.FName = "imgReview5Star";
    $mod.Place(pas.ReviewProducts_u.frmReviewProduct.imgReview5Star.H,pas.ReviewProducts_u.frmReviewProduct.H,'{"x": 272, "y": 46, "w": 48, "h": 49, "hint": "Click to select rating", "showHint": true}');
    pas.ReviewProducts_u.frmReviewProduct.imgReview5Star.OnClick = rtl.createCallback(pas.ReviewProducts_u.frmReviewProduct,"imgReview5StarClick");
    pas.ReviewProducts_u.frmReviewProduct.imgReview5Star.OnMouseEnter = rtl.createCallback(pas.ReviewProducts_u.frmReviewProduct,"imgReview5StarMouseEnter");
    pas.ReviewProducts_u.frmReviewProduct.lblWriteReview = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.ReviewProducts_u.frmReviewProduct]);
    pas.ReviewProducts_u.frmReviewProduct.lblWriteReview.FName = "lblWriteReview";
    $mod.Place(pas.ReviewProducts_u.frmReviewProduct.lblWriteReview.H,pas.ReviewProducts_u.frmReviewProduct.H,'{"x": 141, "y": 125, "w": 76, "h": 15, "text": "Write Review", "fontPx": 13, "fontName": "Roboto", "fontColor": 0, "bold": true, "underline": false}');
    pas.ReviewProducts_u.frmReviewProduct.lblReviewScore = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.ReviewProducts_u.frmReviewProduct]);
    pas.ReviewProducts_u.frmReviewProduct.lblReviewScore.FName = "lblReviewScore";
    $mod.Place(pas.ReviewProducts_u.frmReviewProduct.lblReviewScore.H,pas.ReviewProducts_u.frmReviewProduct.H,'{"x": 35, "y": 104, "w": 289, "h": 15, "autosize": false, "text": "Choose rating", "fontPx": 13, "fontName": "Roboto", "fontColor": 0, "bold": true, "underline": false, "center": true}');
    pas.ReviewProducts_u.frmReviewProduct.btnPublishreview = pas["Vcl.StdCtrls"].TButton.$create("Create$1",[pas.ReviewProducts_u.frmReviewProduct]);
    pas.ReviewProducts_u.frmReviewProduct.btnPublishreview.FName = "btnPublishreview";
    $mod.Place(pas.ReviewProducts_u.frmReviewProduct.btnPublishreview.H,pas.ReviewProducts_u.frmReviewProduct.H,'{"x": 35, "y": 247, "w": 289, "h": 25, "text": "Publish Review", "fontPx": 16, "fontName": "Roboto", "fontColor": 0, "bold": true, "underline": false}');
    pas.ReviewProducts_u.frmReviewProduct.btnPublishreview.OnClick = rtl.createCallback(pas.ReviewProducts_u.frmReviewProduct,"btnPublishreviewClick");
    pas.ReviewProducts_u.frmReviewProduct.memReview = pas["Vcl.StdCtrls"].TMemo.$create("Create$1",[pas.ReviewProducts_u.frmReviewProduct]);
    pas.ReviewProducts_u.frmReviewProduct.memReview.FName = "memReview";
    $mod.Place(pas.ReviewProducts_u.frmReviewProduct.memReview.H,pas.ReviewProducts_u.frmReviewProduct.H,'{"x": 35, "y": 142, "w": 289, "h": 99, "maxLength": 200, "fontPx": 16, "fontName": "Roboto", "fontColor": 0, "bold": false, "underline": false}');
    pas.ReviewProducts_u.frmReviewProduct.memReview.OnKeyPress = rtl.createCallback(pas.ReviewProducts_u.frmReviewProduct,"memReviewKeyPress");
    pas.Reviews_u.frmReviews = pas.Reviews_u.TfrmReviews.$create("Create$1",[null]);
    pas.Reviews_u.frmReviews.FName = "frmReviews";
    $mod.Init(pas.Reviews_u.frmReviews.H,'{"w": 487, "h": 442, "text": "frmReviews", "color": 5305039, "fontPx": 11, "fontName": "Tahoma"}');
    pas.Reviews_u.frmReviews.OnActivate = rtl.createCallback(pas.Reviews_u.frmReviews,"FormActivate");
    pas.Reviews_u.frmReviews.pnlReview1 = pas["Vcl.ExtCtrls"].TPanel.$create("Create$1",[pas.Reviews_u.frmReviews]);
    pas.Reviews_u.frmReviews.pnlReview1.FName = "pnlReview1";
    $mod.Place(pas.Reviews_u.frmReviews.pnlReview1.H,pas.Reviews_u.frmReviews.H,'{"x": 8, "y": 54, "w": 471, "h": 105, "color": 15793151}');
    pas.Reviews_u.frmReviews.lblReviewUser1 = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.Reviews_u.frmReviews]);
    pas.Reviews_u.frmReviews.lblReviewUser1.FName = "lblReviewUser1";
    $mod.Place(pas.Reviews_u.frmReviews.lblReviewUser1.H,pas.Reviews_u.frmReviews.pnlReview1.H,'{"x": 8, "y": 12, "w": 209, "h": 30, "autosize": false, "text": "<User>", "fontPx": 19, "fontName": "Roboto", "fontColor": 0, "bold": true, "underline": false, "center": true}');
    pas.Reviews_u.frmReviews.imgReviewScore1 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.Reviews_u.frmReviews]);
    pas.Reviews_u.frmReviews.imgReviewScore1.FName = "imgReviewScore1";
    $mod.Place(pas.Reviews_u.frmReviews.imgReviewScore1.H,pas.Reviews_u.frmReviews.pnlReview1.H,'{"x": 19, "y": 54, "w": 194, "h": 37, "pic": "dfm_frmreviews_imgreviewscore1", "stretch": true, "proportional": true}');
    pas.Reviews_u.frmReviews.memReview1 = pas["Vcl.StdCtrls"].TMemo.$create("Create$1",[pas.Reviews_u.frmReviews]);
    pas.Reviews_u.frmReviews.memReview1.FName = "memReview1";
    $mod.Place(pas.Reviews_u.frmReviews.memReview1.H,pas.Reviews_u.frmReviews.pnlReview1.H,'{"x": 232, "y": 4, "w": 233, "h": 97, "readonly": true}');
    pas.Reviews_u.frmReviews.btnReviewNext = pas["Vcl.StdCtrls"].TButton.$create("Create$1",[pas.Reviews_u.frmReviews]);
    pas.Reviews_u.frmReviews.btnReviewNext.FName = "btnReviewNext";
    $mod.Place(pas.Reviews_u.frmReviews.btnReviewNext.H,pas.Reviews_u.frmReviews.H,'{"x": 8, "y": 391, "w": 471, "h": 44, "text": "v", "fontPx": 40, "fontName": "Tahoma", "fontColor": 0, "bold": false, "underline": false}');
    pas.Reviews_u.frmReviews.btnReviewNext.OnClick = rtl.createCallback(pas.Reviews_u.frmReviews,"btnReviewNextClick");
    pas.Reviews_u.frmReviews.pnlReview2 = pas["Vcl.ExtCtrls"].TPanel.$create("Create$1",[pas.Reviews_u.frmReviews]);
    pas.Reviews_u.frmReviews.pnlReview2.FName = "pnlReview2";
    $mod.Place(pas.Reviews_u.frmReviews.pnlReview2.H,pas.Reviews_u.frmReviews.H,'{"x": 8, "y": 167, "w": 471, "h": 105, "color": 15793151}');
    pas.Reviews_u.frmReviews.lblReviewUser2 = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.Reviews_u.frmReviews]);
    pas.Reviews_u.frmReviews.lblReviewUser2.FName = "lblReviewUser2";
    $mod.Place(pas.Reviews_u.frmReviews.lblReviewUser2.H,pas.Reviews_u.frmReviews.pnlReview2.H,'{"x": 8, "y": 12, "w": 209, "h": 30, "autosize": false, "text": "<User>", "fontPx": 19, "fontName": "Roboto", "fontColor": 0, "bold": true, "underline": false, "center": true}');
    pas.Reviews_u.frmReviews.imgReviewScore2 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.Reviews_u.frmReviews]);
    pas.Reviews_u.frmReviews.imgReviewScore2.FName = "imgReviewScore2";
    $mod.Place(pas.Reviews_u.frmReviews.imgReviewScore2.H,pas.Reviews_u.frmReviews.pnlReview2.H,'{"x": 19, "y": 54, "w": 194, "h": 37, "pic": "dfm_frmreviews_imgreviewscore2", "stretch": true, "proportional": true}');
    pas.Reviews_u.frmReviews.memReview2 = pas["Vcl.StdCtrls"].TMemo.$create("Create$1",[pas.Reviews_u.frmReviews]);
    pas.Reviews_u.frmReviews.memReview2.FName = "memReview2";
    $mod.Place(pas.Reviews_u.frmReviews.memReview2.H,pas.Reviews_u.frmReviews.pnlReview2.H,'{"x": 232, "y": 4, "w": 233, "h": 97, "readonly": true}');
    pas.Reviews_u.frmReviews.pnlReview3 = pas["Vcl.ExtCtrls"].TPanel.$create("Create$1",[pas.Reviews_u.frmReviews]);
    pas.Reviews_u.frmReviews.pnlReview3.FName = "pnlReview3";
    $mod.Place(pas.Reviews_u.frmReviews.pnlReview3.H,pas.Reviews_u.frmReviews.H,'{"x": 8, "y": 280, "w": 471, "h": 105, "color": 15793151}');
    pas.Reviews_u.frmReviews.lblReviewUser3 = pas["Vcl.StdCtrls"].TLabel.$create("Create$1",[pas.Reviews_u.frmReviews]);
    pas.Reviews_u.frmReviews.lblReviewUser3.FName = "lblReviewUser3";
    $mod.Place(pas.Reviews_u.frmReviews.lblReviewUser3.H,pas.Reviews_u.frmReviews.pnlReview3.H,'{"x": 8, "y": 12, "w": 209, "h": 36, "autosize": false, "text": "<User>", "fontPx": 19, "fontName": "Roboto", "fontColor": 0, "bold": true, "underline": false, "center": true}');
    pas.Reviews_u.frmReviews.imgReviewScore3 = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.Reviews_u.frmReviews]);
    pas.Reviews_u.frmReviews.imgReviewScore3.FName = "imgReviewScore3";
    $mod.Place(pas.Reviews_u.frmReviews.imgReviewScore3.H,pas.Reviews_u.frmReviews.pnlReview3.H,'{"x": 19, "y": 54, "w": 194, "h": 37, "pic": "dfm_frmreviews_imgreviewscore3", "stretch": true, "proportional": true}');
    pas.Reviews_u.frmReviews.memReview3 = pas["Vcl.StdCtrls"].TMemo.$create("Create$1",[pas.Reviews_u.frmReviews]);
    pas.Reviews_u.frmReviews.memReview3.FName = "memReview3";
    $mod.Place(pas.Reviews_u.frmReviews.memReview3.H,pas.Reviews_u.frmReviews.pnlReview3.H,'{"x": 232, "y": 4, "w": 233, "h": 97, "readonly": true}');
    pas.Reviews_u.frmReviews.btnReviewsPrevious = pas["Vcl.StdCtrls"].TButton.$create("Create$1",[pas.Reviews_u.frmReviews]);
    pas.Reviews_u.frmReviews.btnReviewsPrevious.FName = "btnReviewsPrevious";
    $mod.Place(pas.Reviews_u.frmReviews.btnReviewsPrevious.H,pas.Reviews_u.frmReviews.H,'{"x": 8, "y": 4, "w": 471, "h": 44, "text": "^", "fontPx": 40, "fontName": "Tahoma", "fontColor": 0, "bold": false, "underline": false}');
    pas.Reviews_u.frmReviews.btnReviewsPrevious.OnClick = rtl.createCallback(pas.Reviews_u.frmReviews,"btnReviewsPreviousClick");
    pas.EcoScoreCalculator_u.frmEcoScoreCalculator = pas.EcoScoreCalculator_u.TfrmEcoScoreCalculator.$create("Create$1",[null]);
    pas.EcoScoreCalculator_u.frmEcoScoreCalculator.FName = "frmEcoScoreCalculator";
    $mod.Init(pas.EcoScoreCalculator_u.frmEcoScoreCalculator.H,'{"w": 362, "h": 150, "text": "frmEcoScoreCalculator", "color": 15790320, "fontPx": 11, "fontName": "Tahoma"}');
    pas.EcoScoreCalculator_u.frmEcoScoreCalculator.OnActivate = rtl.createCallback(pas.EcoScoreCalculator_u.frmEcoScoreCalculator,"FormActivate");
    pas.EcoScoreCalculator_u.frmEcoScoreCalculator.imgReviewScore = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.EcoScoreCalculator_u.frmEcoScoreCalculator]);
    pas.EcoScoreCalculator_u.frmEcoScoreCalculator.imgReviewScore.FName = "imgReviewScore";
    $mod.Place(pas.EcoScoreCalculator_u.frmEcoScoreCalculator.imgReviewScore.H,pas.EcoScoreCalculator_u.frmEcoScoreCalculator.H,'{"x": 35, "y": 26, "w": 289, "h": 57, "pic": "dfm_frmecoscorecalculator_imgreviewscore", "stretch": true, "proportional": true}');
    pas.EcoScoreCalculator_u.frmEcoScoreCalculator.imgReviewScore.OnMouseLeave = rtl.createCallback(pas.EcoScoreCalculator_u.frmEcoScoreCalculator,"imgReviewScoreMouseLeave");
    pas.EcoScoreCalculator_u.frmEcoScoreCalculator.imgReview1Star = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.EcoScoreCalculator_u.frmEcoScoreCalculator]);
    pas.EcoScoreCalculator_u.frmEcoScoreCalculator.imgReview1Star.FName = "imgReview1Star";
    $mod.Place(pas.EcoScoreCalculator_u.frmEcoScoreCalculator.imgReview1Star.H,pas.EcoScoreCalculator_u.frmEcoScoreCalculator.H,'{"x": 41, "y": 30, "w": 48, "h": 49, "hint": "Click to select rating", "showHint": true}');
    pas.EcoScoreCalculator_u.frmEcoScoreCalculator.imgReview1Star.OnClick = rtl.createCallback(pas.EcoScoreCalculator_u.frmEcoScoreCalculator,"imgReview1StarClick");
    pas.EcoScoreCalculator_u.frmEcoScoreCalculator.imgReview1Star.OnMouseEnter = rtl.createCallback(pas.EcoScoreCalculator_u.frmEcoScoreCalculator,"imgReview1StarMouseEnter");
    pas.EcoScoreCalculator_u.frmEcoScoreCalculator.imgReview2Star = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.EcoScoreCalculator_u.frmEcoScoreCalculator]);
    pas.EcoScoreCalculator_u.frmEcoScoreCalculator.imgReview2Star.FName = "imgReview2Star";
    $mod.Place(pas.EcoScoreCalculator_u.frmEcoScoreCalculator.imgReview2Star.H,pas.EcoScoreCalculator_u.frmEcoScoreCalculator.H,'{"x": 100, "y": 30, "w": 48, "h": 49, "hint": "Click to select rating", "showHint": true}');
    pas.EcoScoreCalculator_u.frmEcoScoreCalculator.imgReview2Star.OnClick = rtl.createCallback(pas.EcoScoreCalculator_u.frmEcoScoreCalculator,"imgReview2StarClick");
    pas.EcoScoreCalculator_u.frmEcoScoreCalculator.imgReview2Star.OnMouseEnter = rtl.createCallback(pas.EcoScoreCalculator_u.frmEcoScoreCalculator,"imgReview2StarMouseEnter");
    pas.EcoScoreCalculator_u.frmEcoScoreCalculator.imgReview3Star = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.EcoScoreCalculator_u.frmEcoScoreCalculator]);
    pas.EcoScoreCalculator_u.frmEcoScoreCalculator.imgReview3Star.FName = "imgReview3Star";
    $mod.Place(pas.EcoScoreCalculator_u.frmEcoScoreCalculator.imgReview3Star.H,pas.EcoScoreCalculator_u.frmEcoScoreCalculator.H,'{"x": 158, "y": 30, "w": 48, "h": 49, "hint": "Click to select rating", "showHint": true}');
    pas.EcoScoreCalculator_u.frmEcoScoreCalculator.imgReview3Star.OnClick = rtl.createCallback(pas.EcoScoreCalculator_u.frmEcoScoreCalculator,"imgReview3StarClick");
    pas.EcoScoreCalculator_u.frmEcoScoreCalculator.imgReview3Star.OnMouseEnter = rtl.createCallback(pas.EcoScoreCalculator_u.frmEcoScoreCalculator,"imgReview3StarMouseEnter");
    pas.EcoScoreCalculator_u.frmEcoScoreCalculator.imgReview4Star = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.EcoScoreCalculator_u.frmEcoScoreCalculator]);
    pas.EcoScoreCalculator_u.frmEcoScoreCalculator.imgReview4Star.FName = "imgReview4Star";
    $mod.Place(pas.EcoScoreCalculator_u.frmEcoScoreCalculator.imgReview4Star.H,pas.EcoScoreCalculator_u.frmEcoScoreCalculator.H,'{"x": 214, "y": 30, "w": 48, "h": 49, "hint": "Click to select rating", "showHint": true}');
    pas.EcoScoreCalculator_u.frmEcoScoreCalculator.imgReview4Star.OnClick = rtl.createCallback(pas.EcoScoreCalculator_u.frmEcoScoreCalculator,"imgReview4StarClick");
    pas.EcoScoreCalculator_u.frmEcoScoreCalculator.imgReview4Star.OnMouseEnter = rtl.createCallback(pas.EcoScoreCalculator_u.frmEcoScoreCalculator,"imgReview4StarMouseEnter");
    pas.EcoScoreCalculator_u.frmEcoScoreCalculator.imgReview5Star = pas["Vcl.ExtCtrls"].TImage.$create("Create$1",[pas.EcoScoreCalculator_u.frmEcoScoreCalculator]);
    pas.EcoScoreCalculator_u.frmEcoScoreCalculator.imgReview5Star.FName = "imgReview5Star";
    $mod.Place(pas.EcoScoreCalculator_u.frmEcoScoreCalculator.imgReview5Star.H,pas.EcoScoreCalculator_u.frmEcoScoreCalculator.H,'{"x": 272, "y": 30, "w": 48, "h": 49, "hint": "Click to select rating", "showHint": true}');
    pas.EcoScoreCalculator_u.frmEcoScoreCalculator.imgReview5Star.OnClick = rtl.createCallback(pas.EcoScoreCalculator_u.frmEcoScoreCalculator,"imgReview5StarClick");
    pas.EcoScoreCalculator_u.frmEcoScoreCalculator.imgReview5Star.OnMouseEnter = rtl.createCallback(pas.EcoScoreCalculator_u.frmEcoScoreCalculator,"imgReview5StarMouseEnter");
    pas.EcoScoreCalculator_u.frmEcoScoreCalculator.btn1 = pas["Vcl.StdCtrls"].TButton.$create("Create$1",[pas.EcoScoreCalculator_u.frmEcoScoreCalculator]);
    pas.EcoScoreCalculator_u.frmEcoScoreCalculator.btn1.FName = "btn1";
    $mod.Place(pas.EcoScoreCalculator_u.frmEcoScoreCalculator.btn1.H,pas.EcoScoreCalculator_u.frmEcoScoreCalculator.H,'{"x": 0, "y": 97, "w": 364, "h": 41, "text": "Rate product", "fontPx": 27, "fontName": "Tahoma", "fontColor": 0, "bold": true, "underline": false}');
    pas.EcoScoreCalculator_u.frmEcoScoreCalculator.btn1.OnClick = rtl.createCallback(pas.EcoScoreCalculator_u.frmEcoScoreCalculator,"btn1Click");
    pas.PAT_u.frmMain.dsMain.DataSet = pas.PAT_u.frmMain.qryMain;
    pas.PAT_u.frmMain.dbgrdPStatistics.SetSource(pas.PAT_u.frmMain.dsMain);
    pas.PAT_u.frmMain.dbgrdPASStats.SetSource(pas.PAT_u.frmMain.dsMain);
  };
  $mod.$main = function () {
    $mod.Build();
    window.MAIN = pas['PAT_u'].frmMain;
  };
});
