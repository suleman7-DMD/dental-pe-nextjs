import {validNode,type Area} from './catchment'
import {polygonIndex} from '../explore/footprint'
import region from './road-region.json'

// Shared by the local itinerary and the batch screen. Also cover the nearby
// ZIPs and street edges which may fall just outside a generalized boundary.
const area=polygonIndex(region as Area)
export const inRoadRegion=(lon:number,lat:number)=>validNode({lon,lat})&&area.inside(lon,lat)
