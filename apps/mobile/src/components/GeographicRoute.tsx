import { useEffect, useMemo, useRef, useState } from 'react';
import { View } from 'react-native';
import { Map, Camera, Marker, GeoJSONSource, Layer, type CameraRef } from '@maplibre/maplibre-react-native';
import { getApiBaseUrl } from '@/services/api';
import { routeBounds, routeLines } from '@/services/routeGeometry';
import { colors as c } from '@/theme/tokens';
import type { GeographicRouteProps } from './GeographicRoute.types';
import { Txt } from './Wayfinder';

// MapLibre requires a compatible new native binary. Never OTA this module to
// the already-installed build. The caller provides the same offline sketch.
export default function GeographicRoute({ markers, paths, active, select, failure, height }: GeographicRouteProps) {
  const camera = useRef<CameraRef>(null);
  const [loaded,setLoaded] = useState(false);
  const fail=useRef(failure);
  useEffect(()=>{fail.current=failure;},[failure]);
  useEffect(()=>{if(loaded)return;const timeout=setTimeout(()=>fail.current(),12000);return()=>clearTimeout(timeout);},[loaded]);
  const bounds = useMemo(()=>routeBounds(markers,paths),[markers,paths]);
  const lines = useMemo(()=>routeLines(paths),[paths]);
  useEffect(()=>{if(loaded)camera.current?.fitBounds(bounds,{padding:{top:30,right:30,bottom:30,left:30},duration:0});},[bounds,loaded]);
  return <Map style={{height,width:'100%'}} mapStyle={getApiBaseUrl()+'/map/styles/liberty'}
    onDidFailLoadingMap={failure} onDidFinishLoadingMap={()=>setLoaded(true)} attribution logo={false}>
    <Camera ref={camera} initialViewState={{bounds,padding:{top:30,right:30,bottom:30,left:30}}} maxZoom={16} />
    <GeoJSONSource id="wayfinder-lines" data={lines}>
      <Layer id="wayfinder-route" type="line" paint={{'line-color':c.accentText,'line-width':3,'line-opacity':0.85}} />
    </GeoJSONSource>
    {markers.map((m,i)=><Marker key={i} id={'stop-'+i} lngLat={[m.location.lng,m.location.lat]} onPress={()=>select(i)}>
      <View accessibilityLabel={m.name} style={{width:32,height:32,borderRadius:16,alignItems:'center',justifyContent:'center',borderWidth:2,borderColor:c.surface,backgroundColor:i===active?c.primary:m.color??c.accentText}}>
        <Txt kind="labelMd" style={{color:c.surface}}>{i+1}</Txt>
      </View>
    </Marker>)}
  </Map>;
}
