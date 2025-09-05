import React, { useRef, useEffect } from 'react';
import maplibregl from 'maplibre-gl';

const Map = ({ routeGeoJSON, heatmapData }) => {
  const mapContainer = useRef(null);
  const map = useRef(null);

  useEffect(() => {
    if (map.current) return;
    const apiKey = import.meta.env.VITE_MAPTILER_KEY;
    const styleUrl = `https://api.maptiler.com/maps/streets-v2/style.json?key=${apiKey}`;

    map.current = new maplibregl.Map({
      container: mapContainer.current,
      style: styleUrl,
      center: [79.95, 23.16],
      zoom: 12
    });

    map.current.on('load', () => {
      // Setup sources and layers
      map.current.addSource('route', { type: 'geojson', data: null });
      map.current.addLayer({ 'id': 'route', 'type': 'line', 'source': 'route', 'paint': { 'line-color': '#007bff', 'line-width': 8 } });
      
      map.current.addSource('hazards', { type: 'geojson', data: null });
      map.current.addLayer({
        'id': 'hazard-heatmap', 'type': 'heatmap', 'source': 'hazards',
        'paint': { /* ... heatmap styles ... */ }
      });
    });
  }, []);

  useEffect(() => {
    if (!map.current) return;
    const source = map.current.getSource('route');
    if (source) source.setData(routeGeoJSON || { type: 'FeatureCollection', features: [] });
  }, [routeGeoJSON]);

  useEffect(() => {
    if (!map.current) return;
    const source = map.current.getSource('hazards');
    if (source) source.setData(heatmapData || { type: 'FeatureCollection', features: [] });
  }, [heatmapData]);

  return (
    <div className="map-container" ref={mapContainer} />
  );
};

export default Map;