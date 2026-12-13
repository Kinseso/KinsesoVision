import {useCallback,useRef,useLayoutEffect} from "react"
export function useEffectEvent<A extends unknown[],B>(fn:(...args:A)=>B){
 const latest=useRef(fn)
 useLayoutEffect(()=>{latest.current=fn},[fn])
 return useCallback((...args:A)=>latest.current(...args),[])
}
