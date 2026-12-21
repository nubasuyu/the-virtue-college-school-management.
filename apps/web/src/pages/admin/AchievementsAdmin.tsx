import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../../lib/axios';

export default function AchievementsAdmin() {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [achievements, setAchievements] = useState<any[]>([]);
  const [uploading, setUploading] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    const userStr = localStorage.getItem('user');
    if (!userStr) navigate('/login');
    fetchAchievements();
  }, [navigate]);

  const fetchAchievements = async () => {
    try {
      const res = await api.get('/achievements');
      setAchievements(res.data);
    } catch (err) { console.error(err); }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file || !title) return alert('Please provide an image and title');
    
    setUploading(true);
    try {
      const formData = new FormData();
      formData.append('file', file);
      
      // 1. Upload to Cloudinary
      const uploadRes = await api.post('/achievements/upload', formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });
      const imageUrl = uploadRes.data.imageUrl;

      // 2. Save to Database
      await api.post('/achievements', { title, description, imageUrl });
      
      setTitle(''); setDescription(''); setFile(null);
      fetchAchievements();
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed');
    } finally { setUploading(false); }
  };

  const handleDelete = async (id: string) => {
    if (!window.confirm('Delete this achievement?')) return;
    try {
      await api.delete(`/achievements/${id}`);
      fetchAchievements();
    } catch (err) { alert('Failed to delete'); }
  };

  return (
    <div className="min-h-screen bg-gray-50 p-8">
      <div className="max-w-4xl mx-auto">
        <h1 className="text-3xl font-bold text-gray-800 mb-8">Manage Achievements</h1>
        
        <div className="bg-white p-6 rounded-lg shadow mb-8">
          <h2 className="text-xl font-semibold mb-4">Add New Achievement</h2>
          <form onSubmit={handleSubmit} className="space-y-4">
            <input type="text" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Title" className="w-full px-3 py-2 border rounded-md" required />
            <textarea value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Description (Optional)" className="w-full px-3 py-2 border rounded-md" rows={3} />
            <input type="file" accept="image/*" onChange={(e) => setFile(e.target.files?.[0] || null)} className="w-full" required />
            <button type="submit" disabled={uploading} className="w-full bg-blue-600 text-white py-2 rounded-md hover:bg-blue-700 disabled:bg-gray-400">
              {uploading ? 'Uploading...' : 'Save Achievement'}
            </button>
          </form>
        </div>

        <div className="bg-white p-6 rounded-lg shadow">
          <h2 className="text-xl font-semibold mb-4">Existing Achievements</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {achievements.map((ach) => (
              <div key={ach.id} className="border rounded-lg p-4 flex flex-col">
                <img src={ach.imageUrl} alt={ach.title} className="w-full h-48 object-cover rounded mb-2" />
                <h3 className="font-bold text-lg">{ach.title}</h3>
                <p className="text-gray-600 text-sm mb-4 flex-grow">{ach.description}</p>
                <button onClick={() => handleDelete(ach.id)} className="bg-red-500 text-white px-4 py-2 rounded hover:bg-red-600">Delete</button>
              </div>
            ))}
          </div>
          {achievements.length === 0 && <p className="text-gray-500">No achievements yet.</p>}
        </div>
      </div>
    </div>
  );
}