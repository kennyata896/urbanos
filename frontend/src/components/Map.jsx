import React, { useRef, useEffect, useState } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import maplibregl from 'maplibre-gl';
import axios from 'axios';

const MapPage = () => {
  const MAPTILER_API_KEY = "tFXDpeXdbYs4ePxhWUit";

  const mapContainer = useRef(null);
  const map = useRef(null);
  const [searchParams] = useSearchParams();
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);
  const [routeInfo, setRouteInfo] = useState(null);
  const [isReportModeActive, setIsReportModeActive] = useState(false);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [newHazardCoords, setNewHazardCoords] = useState(null);
  const [reportType, setReportType] = useState('Pothole');
  const [reportDescription, setReportDescription] = useState('');
  const [reportStatus, setReportStatus] = useState('');
  const [areHeatmapsVisible, setAreHeatmapsVisible] = useState(true);

  const reportModeRef = useRef(isReportModeActive);
  useEffect(() => {
    reportModeRef.current = isReportModeActive;
  }, [isReportModeActive]);

  useEffect(() => {
    if (map.current) return;
    const styleUrl = `https://api.maptiler.com/maps/streets-v2/style.json?key=${MAPTILER_API_KEY}`;
    map.current = new maplibregl.Map({ container: mapContainer.current, style: styleUrl, center: [79.95, 23.16], zoom: 12 });

    map.current.on('load', async () => {
      map.current.addSource('route-source', { type: 'geojson', data: null });
      map.current.addSource('pothole-source', { type: 'geojson', data: null });
      map.current.addSource('traffic-source', { type: 'geojson', data: null });
      map.current.addSource('crime-source', { type: 'geojson', data: null });

      map.current.addLayer({ id: 'pothole-heatmap', type: 'heatmap', source: 'pothole-source', paint: { 'heatmap-intensity': 1.2, 'heatmap-radius': 30, 'heatmap-color': ['interpolate',['linear'],['heatmap-density'],0,'rgba(255,193,7,0)',0.5,'rgba(255,193,7,0.7)',1,'rgba(255,87,34,0.95)'] } });
      map.current.addLayer({ id: 'traffic-heatmap', type: 'heatmap', source: 'traffic-source', paint: { 'heatmap-intensity': 1.5, 'heatmap-radius': 35, 'heatmap-color': ['interpolate',['linear'],['heatmap-density'],0,'rgba(76,175,80,0)',0.5,'rgba(255,235,59,0.8)',1,'rgb(244,67,54)'] } });
      map.current.addLayer({ id: 'crime-heatmap', type: 'heatmap', source: 'crime-source', paint: { 'heatmap-intensity': 1.3, 'heatmap-radius': 40, 'heatmap-color': ['interpolate',['linear'],['heatmap-density'],0,'rgba(33,150,243,0)',0.5,'rgba(63,81,181,0.7)',1,'rgba(103,58,183,0.9)'] } });
      map.current.addLayer({ id: 'route-layer', type: 'line', source: 'route-source', layout: { 'line-join': 'round', 'line-cap': 'round' }, paint: { 'line-color': '#007bff', 'line-width': 6 } });
      
      map.current.on('click', (e) => {
        if (reportModeRef.current) {
          setNewHazardCoords([e.lngLat.lng, e.lngLat.lat]);
          setIsModalOpen(true);
          setIsReportModeActive(false);
        }
      });

      try {
        const startId = searchParams.get('start');
        const endId = searchParams.get('end');
        const type = searchParams.get('type');
        
        const locationsRes = await axios.get('http://127.0.0.1:5000/api/locations');
        const startLocation = locationsRes.data.find(loc => loc.id === startId);
        const endLocation = locationsRes.data.find(loc => loc.id === endId);

        if (startLocation && endLocation) {
          const startCoords = startLocation.coords;
          const endCoords = endLocation.coords;
          
          const routeUrl = `http://127.0.0.1:5000/api/${type}-route`;
          const params = { start_lon: startCoords[0], start_lat: startCoords[1], end_lon: endCoords[0], end_lat: endCoords[1] };
          
          const [routeRes, potholeRes, trafficRes, crimeRes] = await Promise.all([
            axios.get(routeUrl, { params }),
            axios.get('http://127.0.0.1:5000/api/hazard-heatmap'),
            axios.get('http://127.0.0.1:5000/api/traffic-heatmap'),
            axios.get('http://127.0.0.1:5000/api/crime-heatmap')
          ]);

          const routeData = routeRes.data;
          
          map.current.getSource('pothole-source').setData(potholeRes.data);
          map.current.getSource('traffic-source').setData(trafficRes.data);
          map.current.getSource('crime-source').setData(crimeRes.data);

          map.current.setLayoutProperty('pothole-heatmap', 'visibility', 'visible');
          map.current.setLayoutProperty('traffic-heatmap', 'visibility', type === 'fast' ? 'visible' : 'none');
          map.current.setLayoutProperty('crime-heatmap', 'visibility', type === 'safe' ? 'visible' : 'none');
          
          if (routeData && routeData.geometry) {
            map.current.getSource('route-source').setData(routeData.geometry);
            const routeColor = type === 'safe' ? '#28a745' : '#007bff';
            map.current.setPaintProperty('route-layer', 'line-color', routeColor);

            const distanceKm = (routeData.distance / 1000).toFixed(2);
            const durationMin = Math.round(routeData.duration / 60);
            setRouteInfo({ distance: distanceKm, duration: durationMin });

            const startEl = document.createElement('div');
            startEl.className = 'marker-start';
            const startPopup = new maplibregl.Popup({ offset: 25, className: 'custom-popup' }).setHTML(`<div class="popup-title">${startLocation.name}</div>`);
            new maplibregl.Marker({element: startEl}).setLngLat(startCoords).setPopup(startPopup).addTo(map.current);

            const endEl = document.createElement('div');
            endEl.className = 'marker-end';
            const endPopup = new maplibregl.Popup({ offset: 25, className: 'custom-popup' }).setHTML(`<div class="popup-title">${endLocation.name}</div>`);
            new maplibregl.Marker({element: endEl}).setLngLat(endCoords).setPopup(endPopup).addTo(map.current);
            
            const coordinates = routeData.geometry.coordinates;
            const bounds = coordinates.reduce((b, c) => b.extend(c), new maplibregl.LngLatBounds(coordinates[0], coordinates[0]));
            map.current.fitBounds(bounds, { padding: 80 });
          }
        }
      } catch (err) {
        setError('Could not load route data. Is the backend running?');
      } finally {
        setIsLoading(false);
      }
    });

    return () => { map.current?.remove(); map.current = null; };
  }, []);

  const toggleHeatmaps = () => {
    const newVisibility = !areHeatmapsVisible;
    setAreHeatmapsVisible(newVisibility);
    const visibilityValue = newVisibility ? 'visible' : 'none';
    const type = searchParams.get('type');
    if (map.current) {
        map.current.setLayoutProperty('pothole-heatmap', 'visibility', visibilityValue);
        if (type === 'fast') {
          map.current.setLayoutProperty('traffic-heatmap', 'visibility', visibilityValue);
        }
        if (type === 'safe') {
          map.current.setLayoutProperty('crime-heatmap', 'visibility', visibilityValue);
        }
    }
  };

  const handleEnterReportMode = () => { setIsReportModeActive(true); setReportStatus(''); };
  const handleCancelReport = () => { setIsModalOpen(false); setIsReportModeActive(false); setReportStatus(''); };
  
  const handleReportSubmit = async (e) => {
    e.preventDefault();
    if (!newHazardCoords) return;
    const reportData = { coords: newHazardCoords, type: reportType, description: reportDescription };

    try {
      // THE FIX IS HERE: Changed '12.0.0.1' to the correct '127.0.0.1'
      const response = await axios.post('http://127.0.0.1:5000/api/report-hazard', reportData);
      
      setReportStatus('Report submitted successfully!');
      
      setTimeout(() => {
        setIsModalOpen(false);
        setReportDescription('');
      }, 2000);

    } catch (err) {
      console.error("Failed to submit report. Full error object:", err);
      if (err.response) {
        console.error("Backend responded with:", err.response.data);
      }
      setReportStatus('Failed to submit report. Please try again.');
    }
  };

  return (
    <div className="map-wrap">
      {isModalOpen && (
        <div className="report-modal-backdrop">
          <div className="report-modal-content">
            <h3>Report a Hazard</h3>
            <p>Location selected. Please provide details.</p>
            <form onSubmit={handleReportSubmit}>
              <div className="form-group"><label>Hazard Type</label><select value={reportType} onChange={(e) => setReportType(e.target.value)}><option>Pothole</option><option>Damaged Road</option><option>Water Logging</option><option>Street Light Out</option><option>Other</option></select></div>
              <div className="form-group"><label>Description (Optional)</label><textarea rows="3" value={reportDescription} onChange={(e) => setReportDescription(e.target.value)} /></div>
              <div className="report-modal-actions"><button type="button" className="btn-cancel" onClick={handleCancelReport}>Cancel</button><button type="submit" className="btn-submit">Submit Report</button></div>
              {reportStatus && <p className="report-status">{reportStatus}</p>}
            </form>
          </div>
        </div>
      )}
      <div className="map-controls">
        <Link to="/"><button>Plan a New Route</button></Link>
        <button onClick={toggleHeatmaps}>{areHeatmapsVisible ? 'Hide Heatmaps' : 'Show Heatmaps'}</button>
        <button onClick={handleEnterReportMode} className="btn-report" disabled={isReportModeActive}>Report Hazard</button>
        {isReportModeActive && (<div className="report-instruction">Click on the map to place your report.</div>)}
        {routeInfo && (
          <div className="route-info">
            <h3>Route Details</h3>
            <p><strong>Distance:</strong> {routeInfo.distance} km</p>
            <p><strong>Duration:</strong> {routeInfo.duration} minutes</p>
          </div>
        )}
        {isLoading && !routeInfo && <div>Loading Route...</div>}
        {error && <div style={{color: 'red', maxWidth: '150px'}}>{error}</div>}
      </div>
      <div ref={mapContainer} className={`map-container ${isReportModeActive ? 'reporting-active' : ''}`} />
    </div>
  );
};

export default MapPage;