import { useEffect, useRef } from 'react';
import type { Map as LibreMap, Marker as LibreMarker, GeoJSONSource } from 'maplibre-gl';
import { getApiBaseUrl } from '@/services/api';
import { routeBounds, routeLines } from '@/services/routeGeometry';
import { colors as c } from '@/theme/tokens';
import type { GeographicRouteProps } from './GeographicRoute.types';
import 'maplibre-gl/dist/maplibre-gl.css';

export default function GeographicRoute({ markers, paths, active, select, failure, height }: GeographicRouteProps) {
  const container=useRef<HTMLDivElement>(null);
  const map=useRef<LibreMap | null>(null);
  const markersRef=useRef<LibreMarker[]>([]);
  const props=useRef({markers,paths,active,select,failure});
  useEffect(()=>{props.current={markers,paths,active,select,failure};},[markers,paths,active,select,failure]);
  useEffect(()=>{
    let gone=false;
    let resize: ResizeObserver | undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let loaded=false;
    async function init(){
      try {
        // Import only when the map is opened; static shell remains small.
        const lib=await import('maplibre-gl/dist/maplibre-gl-csp.js');
        if(gone||!container.current)return;
        lib.setWorkerUrl('/maplibre-gl-csp-worker.js');
        const instance=new lib.Map({container:container.current,style:getApiBaseUrl()+'/map/styles/liberty',maxZoom:16,attributionControl:{compact:true},dragRotate:false,touchPitch:false});
        map.current=instance;
        instance.addControl(new lib.NavigationControl({showCompass:false}),'top-right');
        const draw=()=>{
          if(gone || !instance.isStyleLoaded()) return;
          const p=props.current;
          const source=instance.getSource<GeoJSONSource>('wayfinder-lines');
          if(source && source.type==='geojson') source.setData(routeLines(p.paths));
          else {
            instance.addSource('wayfinder-lines',{type:'geojson',data:routeLines(p.paths)});
            instance.addLayer({id:'wayfinder-route',source:'wayfinder-lines',type:'line',paint:{'line-color':c.accentText,'line-width':3,'line-opacity':0.85}});
          }
          markersRef.current.forEach(m=>m.remove());markersRef.current=[];
          p.markers.forEach((marker,i)=>{
            const el=document.createElement('button');
            el.type='button';el.textContent=String(i+1);el.setAttribute('aria-label',marker.name);el.style.cssText='width:32px;height:32px;border-radius:50%;border:2px solid white;color:white;font:600 14px system-ui;cursor:pointer;background:'+(i===p.active?c.primary:marker.color??c.accentText);
            el.onclick=()=>props.current.select(i);
            markersRef.current.push(new lib.Marker({element:el}).setLngLat([marker.location.lng,marker.location.lat]).addTo(instance));
          });
          const [w,s,e,n]=routeBounds(p.markers,p.paths);instance.fitBounds([[w,s],[e,n]],{padding:35,duration:0,maxZoom:15});
        };
        instance.on('load',()=>{loaded=true;if(timer)clearTimeout(timer);draw();});
        instance.on('error',()=>{if(!loaded&&!gone)props.current.failure();});
        resize=new ResizeObserver(()=>instance.resize());resize.observe(container.current);
        timer=setTimeout(()=>{if(!loaded&&!gone)props.current.failure();},10000);
        // The parent remounts the component for changed day/route geometry.
      }catch{if(!gone)props.current.failure();}
    }
    void init();
    return()=>{gone=true;resize?.disconnect();if(timer)clearTimeout(timer);markersRef.current.forEach(m=>m.remove());markersRef.current=[];map.current?.remove();map.current=null;};
  },[]);
  useEffect(()=>{markersRef.current.forEach((m,i)=>{m.getElement().style.background=i===active?c.primary:markers[i]?.color??c.accentText;});},[active,markers]);
  return <div ref={container} aria-label="Interactive route map" style={{width:'100%',height,position:'relative'}} />;
}
