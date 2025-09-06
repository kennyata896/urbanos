import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';

const HomePage = () => {
  const navigate = useNavigate();
  const [locations, setLocations] = useState([]);
  const [start, setStart] = useState('');
  const [end, setEnd] = useState('');
  const [routeType, setRouteType] = useState('safe');
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    axios.get('http://127.0.0.1:5000/api/locations')
      .then(res => {
        setLocations(res.data);
        if (res.data.length >= 2) {
          setStart(res.data[0].id);
          setEnd(res.data[1].id);
        }
      })
      .catch(() => setError("Could not connect to backend. Is it running?"));
  }, []);

  const handleSubmit = (e) => {
    e.preventDefault();
    setIsSubmitting(true);
    setTimeout(() => {
      navigate(`/map?start=${start}&end=${end}&type=${routeType}`);
    }, 150);
  };

  return (
    <div className="homepage-container final-design">
      <div className="form-card final-design">
        <h1>URBANOS</h1>
        <p>Intelligence for your city life...</p>
        {error ? <p style={{color:'#dc3545'}}>{error}</p> : (
          <form onSubmit={handleSubmit}>
            <div className="form-group final-design">
              <div className="select-wrapper">
                <select value={start} onChange={(e)=>setStart(e.target.value)} disabled={!locations.length}>
                  {locations.map(loc => <option key={loc.id} value={loc.id}>{loc.name}</option>)}
                </select>
              </div>
            </div>
            <div className="form-group final-design">
              <div className="select-wrapper">
                <select value={end} onChange={(e)=>setEnd(e.target.value)} disabled={!locations.length}>
                  {locations.map(loc => <option key={loc.id} value={loc.id}>{loc.name}</option>)}
                </select>
              </div>
            </div>
            <p className="route-question">What route are you looking forward to today?</p>
            <div className="route-type-selector final-design">
              <button type="button" className={routeType==='safe' ? 'active':''} onClick={()=>setRouteType('safe')}>Safe</button>
              <button type="button" className={routeType==='fast' ? 'active':''} onClick={()=>setRouteType('fast')}>Fast</button>
            </div>
            <button type="submit" className="submit-btn final-design" disabled={!locations.length || isSubmitting}>
              {isSubmitting ? (<div className="spinner"></div>) : ('Plan my route!')}
            </button>
          </form>
        )}
      </div>
    </div>
  );
};

export default HomePage;