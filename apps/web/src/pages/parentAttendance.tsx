import { useEffect, useState } from 'react';
import api from '../lib/axios';

export default function ParentAttendance() {
  const [children, setChildren] = useState<any[]>([]);
  const [selectedChildId, setSelectedChildId] = useState('');
  const [records, setRecords] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);

  // Fetch children on load
  useEffect(() => {
    api.get('/parents/my-children')
      .then(res => {
        setChildren(res.data);
        if (res.data.length > 0) setSelectedChildId(res.data[0].id);
      })
      .catch(err => console.error('Failed to fetch children', err));
  }, []);

  // Fetch attendance when child is selected
  useEffect(() => {
    if (!selectedChildId) return;
    setLoading(true);
    api.get(`/attendance/student/${selectedChildId}`)
      .then(res => setRecords(res.data))
      .catch(err => console.error('Failed to fetch attendance', err))
      .finally(() => setLoading(false));
  }, [selectedChildId]);

  return (
    <div className="space-y-6 p-4">
      <h2 className="text-2xl font-bold text-gray-800">My Child's Attendance</h2>
      
      {/* Child Selector */}
      {children.length > 1 && (
        <select 
          value={selectedChildId} 
          onChange={(e) => setSelectedChildId(e.target.value)}
          className="w-full p-3 border rounded-lg bg-white"
        >
          {children.map(child => (
            <option key={child.id} value={child.id}>
              {child.firstName} {child.lastName}
            </option>
          ))}
        </select>
      )}

      {/* Attendance List */}
      {loading ? (
        <p className="text-center text-gray-500">Loading records...</p>
      ) : records.length === 0 ? (
        <p className="text-center text-gray-500">No attendance records found.</p>
      ) : (
        <div className="bg-white rounded-lg shadow overflow-hidden">
          <table className="w-full text-left">
            <thead className="bg-gray-50 border-b">
              <tr>
                <th className="p-4">Date</th>
                <th className="p-4">Status</th>
                <th className="p-4">Check-In</th>
              </tr>
            </thead>
            <tbody>
              {records.map((record) => (
                <tr key={record.id} className="border-b hover:bg-gray-50">
                  <td className="p-4">{new Date(record.date).toLocaleDateString()}</td>
                  <td className="p-4">
                    <span className={`px-3 py-1 rounded-full text-xs font-bold ${
                      record.status === 'PRESENT' ? 'bg-green-100 text-green-800' :
                      record.status === 'LATE' ? 'bg-yellow-100 text-yellow-800' :
                      'bg-red-100 text-red-800'
                    }`}>
                      {record.status}
                    </span>
                  </td>
                  <td className="p-4">
                    {record.checkInTime ? new Date(record.checkInTime).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'}) : '-'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}