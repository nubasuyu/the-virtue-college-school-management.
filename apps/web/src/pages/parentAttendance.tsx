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
    <div className="space-y-6 p-4 md:p-6">
      <h2 className="text-2xl font-bold text-[#5C4033]">My Child's Attendance</h2>
      
      {/* Child Selector */}
      {children.length > 1 && (
        <div className="bg-white p-4 rounded-lg shadow">
          <label className="block text-sm font-medium text-gray-700 mb-2">Select Child</label>
          <select 
            value={selectedChildId} 
            onChange={(e) => setSelectedChildId(e.target.value)}
            className="w-full p-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#5C4033]"
          >
            {children.map(child => (
              <option key={child.id} value={child.id}>
                {child.firstName} {child.lastName} ({child.admissionNo})
              </option>
            ))}
          </select>
        </div>
      )}

      {/* Attendance List */}
      {loading ? (
        <p className="text-center text-gray-500 py-8">Loading records...</p>
      ) : records.length === 0 ? (
        <div className="bg-white p-8 rounded-lg shadow text-center text-gray-500">
          No attendance records found for this student.
        </div>
      ) : (
        <div className="bg-white rounded-lg shadow overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead className="bg-[#5C4033] text-[#FFFDD0]">
                <tr>
                  <th className="p-4">Date</th>
                  <th className="p-4">Status</th>
                  <th className="p-4">Check-In</th>
                  <th className="p-4">Check-Out</th> {/* 👈 Added Check-Out Column */}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200">
                {records.map((record) => (
                  <tr key={record.id} className="hover:bg-gray-50">
                    <td className="p-4 font-medium text-gray-800">
                      {new Date(record.date).toLocaleDateString('en-US', { 
                        weekday: 'short', year: 'numeric', month: 'short', day: 'numeric' 
                      })}
                    </td>
                    <td className="p-4">
                      <span className={`px-3 py-1 rounded-full text-xs font-bold ${
                        record.status === 'PRESENT' ? 'bg-green-100 text-green-800' :
                        record.status === 'LATE' ? 'bg-yellow-100 text-yellow-800' :
                        record.status === 'ABSENT' ? 'bg-red-100 text-red-800' :
                        'bg-blue-100 text-blue-800'
                      }`}>
                        {record.status}
                      </span>
                    </td>
                    <td className="p-4 text-gray-600">
                      {record.checkInTime ? new Date(record.checkInTime).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'}) : '-'}
                    </td>
                    <td className="p-4 text-gray-600">
                      {record.checkOutTime ? new Date(record.checkOutTime).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'}) : '-'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}