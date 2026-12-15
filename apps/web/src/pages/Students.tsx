import { useEffect, useState } from 'react';
import api from '../lib/axios';
import AddStudentWizard from '../components/AddStudentWizard';
import StudentIdCard from '../components/StudentIdCard';
import ManageStudentFees from '../components/ManageStudentFees';

interface Student {
  id: string;
  firstName: string;
  lastName: string;
  admissionNo: string;
  gender: string;
  photoUrl?: string;
}

export default function Students() {
  const [students, setStudents] = useState<Student[]>([]);
  const [loading, setLoading] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editStudent, setEditStudent] = useState<any>(null);
  const [user, setUser] = useState<any>(null);
  
  // State for ID Card Modal
  const [idCardStudent, setIdCardStudent] = useState<Student | null>(null);
  
  // State for Fee Management Modal
  const [feeStudent, setFeeStudent] = useState<any>(null);

  // 👇 NEW: State for batch selection
  const [selectedStudents, setSelectedStudents] = useState<string[]>([]);

  useEffect(() => {
    console.log('🔄 [Students] Component mounted. Starting initial fetch...');
    fetchStudents();
    
    const storedUser = localStorage.getItem('user');
    if (storedUser) {
      try {
        const parsedUser = JSON.parse(storedUser);
        setUser(parsedUser);
        console.log('👤 [Students] User loaded from localStorage. Role:', parsedUser.role);
      } catch (e) {
        console.error('❌ [Students] Failed to parse user from localStorage', e);
      }
    }
  }, []);

  const fetchStudents = async () => {
    console.log('📡 [Students] fetchStudents called. Setting loading = true');
    setLoading(true);
    try {
      const response = await api.get('/student');
      console.log('✅ [Students] API response received successfully. Data length:', response.data?.length);
      setStudents(response.data || []);
    } catch (error) {
      console.error('❌ [Students] Error fetching students:', error);
      setStudents([]);
    } finally {
      console.log('🏁 [Students] fetchStudents finished. Setting loading = false');
      setLoading(false);
    }
  };

  const canAdd = user?.role && ['SUPER_ADMIN', 'SCHOOL_ADMIN'].includes(user.role);
  const canEdit = user?.role && ['SUPER_ADMIN', 'SCHOOL_ADMIN', 'TEACHER'].includes(user.role);
  const canDelete = user?.role && ['SUPER_ADMIN', 'SCHOOL_ADMIN'].includes(user.role);

  const handleDelete = async (id: string, name: string) => {
    if (window.confirm(`Are you sure you want to delete ${name}? This cannot be undone.`)) {
      try {
        await api.delete(`/student/${id}`);
        fetchStudents();
      } catch (error) {
        console.error('Failed to delete student:', error);
        alert('Failed to delete student.');
      }
    }
  };

  const handleEdit = (student: any) => {
    setEditStudent(student);
    setIsModalOpen(true);
  };

  const handleCloseModal = () => {
    setEditStudent(null);
    setIsModalOpen(false);
  };

  // 👇 NEW: Batch selection handlers
  const toggleSelectAll = () => {
    if (selectedStudents.length === students.length) {
      setSelectedStudents([]);
    } else {
      setSelectedStudents(students.map((s) => s.id));
    }
  };

  const toggleSelectOne = (id: string) => {
    if (selectedStudents.includes(id)) {
      setSelectedStudents(selectedStudents.filter((s) => s !== id));
    } else {
      setSelectedStudents([...selectedStudents, id]);
    }
  };

  // 👇 NEW: Batch print function
  const handleBatchPrint = (ids: string[]) => {
    const studentsToPrint = students.filter((s) => ids.includes(s.id));

    const printWindow = window.open('', '_blank');
    if (!printWindow) {
      alert('Please allow popups to print ID cards.');
      return;
    }

    printWindow.document.write(`
      <!DOCTYPE html>
      <html>
      <head>
        <title>Print ID Cards - The Virtue College</title>
        <style>
          @media print {
            @page { margin: 10mm; size: A4; }
            * {
              -webkit-print-color-adjust: exact !important;
              print-color-adjust: exact !important;
              color-adjust: exact !important;
            }
          }
          
          body { 
            font-family: Arial, sans-serif; 
            margin: 0; 
            padding: 20px;
          }
          
          .id-grid {
            display: grid;
            grid-template-columns: 1fr 1fr;
            gap: 15px;
          }

          .id-card {
            width: 85.6mm;
            height: 53.98mm;
            border: 1px solid #ccc;
            border-radius: 8px;
            overflow: hidden;
            background: white;
            box-shadow: 0 2px 4px rgba(0,0,0,0.1);
            page-break-inside: avoid;
            display: flex;
            flex-direction: column;
          }

          .id-header {
            background-color: #5C4033 !important;
            color: #FFFDD0 !important;
            padding: 8px;
            text-align: center;
            font-weight: bold;
            font-size: 14px;
          }

          .id-body {
            padding: 10px;
            display: flex;
            gap: 10px;
            flex: 1;
          }

          .id-photo {
            width: 60px;
            height: 60px;
            background: #eee;
            border-radius: 4px;
            overflow: hidden;
          }

          .id-photo img {
            width: 100%;
            height: 100%;
            object-fit: cover;
          }

          .id-details { 
            font-size: 12px; 
            line-height: 1.4; 
          }
          
          .id-details strong { 
            display: block; 
            color: #5C4033;
            font-size: 10px;
            margin-top: 4px;
          }
        </style>
      </head>
      <body>
        <div class="id-grid">
          ${studentsToPrint.map((s) => `
            <div class="id-card">
              <div class="id-header">THE VIRTUE COLLEGE</div>
              <div class="id-body">
                <div class="id-photo">
                  ${s.photoUrl ? `<img src="${s.photoUrl}" />` : 'Photo'}
                </div>
                <div class="id-details">
                  <strong>NAME</strong> ${s.firstName} ${s.lastName}<br/>
                  <strong>ADMISSION NO</strong> ${s.admissionNo}<br/>
                  <strong>GENDER</strong> ${s.gender}
                </div>
              </div>
            </div>
          `).join('')}
        </div>
        <script>
          window.onload = function() { window.print(); }
        </script>
      </body>
      </html>
    `);
    
    printWindow.document.close();
  };

  console.log('🎨 [Students] Rendering... loading =', loading, ' | students count =', students.length);

  if (loading) {
    return (
      <div className="p-4 text-gray-600 flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-brown-800 mr-3"></div>
        Loading students...
      </div>
    );
  }

  return (
    <div className="bg-white rounded-lg shadow p-6">
      <div className="flex justify-between items-center mb-6">
        <h2 className="text-2xl font-bold text-brown-800">All Students</h2>
        
        {canAdd && (
          <button 
            onClick={() => { setEditStudent(null); setIsModalOpen(true); }}
            className="bg-brown-800 text-cream-50 px-4 py-2 rounded-lg hover:bg-brown-900 transition font-medium shadow-sm"
          >
            + Add New Student
          </button>
        )}
      </div>
      
      {/* 👇 NEW: Batch Print Button */}
      {selectedStudents.length > 0 && (
        <div className="mb-4 p-3 bg-blue-50 border border-blue-200 rounded-lg flex justify-between items-center">
          <span className="text-blue-800 font-medium">
            {selectedStudents.length} student(s) selected
          </span>
          <div className="flex gap-2">
            <button 
              onClick={() => setSelectedStudents([])}
              className="px-3 py-1 text-sm bg-gray-200 text-gray-700 rounded hover:bg-gray-300"
            >
              Clear Selection
            </button>
            <button 
              onClick={() => handleBatchPrint(selectedStudents)}
              className="px-4 py-1 text-sm bg-brown-800 text-cream-50 rounded hover:bg-brown-900 font-medium"
            >
              🖨️ Print {selectedStudents.length} ID Card(s)
            </button>
          </div>
        </div>
      )}

      <div className="overflow-x-auto">
        <table className="min-w-full text-left text-sm whitespace-nowrap">
          <thead className="uppercase tracking-wider border-b-2 border-gray-200 bg-cream-50 text-brown-800">
            <tr>
              {/* 👇 NEW: Checkbox column */}
              <th scope="col" className="px-6 py-4 w-10">
                <input 
                  type="checkbox"
                  checked={selectedStudents.length === students.length && students.length > 0}
                  onChange={toggleSelectAll}
                  className="w-4 h-4 cursor-pointer"
                />
              </th>
              <th scope="col" className="px-6 py-4">Admission No</th>
              <th scope="col" className="px-6 py-4">Full Name</th>
              <th scope="col" className="px-6 py-4">Gender</th>
              <th scope="col" className="px-6 py-4">Actions</th>
            </tr>
          </thead>
          <tbody>
            {students.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-6 py-8 text-center text-gray-500">
                  No students found.
                </td>
              </tr>
            ) : (
              students.map((student) => (
                <tr key={student.id} className="border-b border-gray-200 hover:bg-cream-50 transition">
                  {/* 👇 NEW: Checkbox for each row */}
                  <td className="px-6 py-4">
                    <input 
                      type="checkbox"
                      checked={selectedStudents.includes(student.id)}
                      onChange={() => toggleSelectOne(student.id)}
                      className="w-4 h-4 cursor-pointer"
                    />
                  </td>
                  <td className="px-6 py-4 font-mono text-brown-800 font-semibold">{student.admissionNo}</td>
                  <td className="px-6 py-4 font-medium text-gray-900">
                    {student.firstName} {student.lastName}
                  </td>
                  <td className="px-6 py-4">{student.gender}</td>
                  <td className="px-6 py-4">
                    <div className="flex gap-3">
                      {/* Fees Button */}
                      <button 
                        onClick={() => setFeeStudent(student)} 
                        className="text-purple-600 hover:text-purple-800 hover:underline text-sm font-medium mr-3"
                      >
                        Fees
                      </button>

                      {/* ID Card Button */}
                      <button 
                        onClick={() => setIdCardStudent(student)}
                        className="text-green-600 hover:text-green-800 hover:underline text-sm font-medium"
                      >
                        ID Card
                      </button>

                      {canEdit && (
                        <button 
                          onClick={() => handleEdit(student)} 
                          className="text-blue-600 hover:text-blue-800 hover:underline text-sm font-medium"
                        >
                          Edit
                        </button>
                      )}
                      
                      {canDelete && (
                        <button 
                          onClick={() => handleDelete(student.id, `${student.firstName} ${student.lastName}`)} 
                          className="text-red-600 hover:text-red-800 hover:underline text-sm font-medium"
                        >
                          Delete
                        </button>
                      )}
                      
                      {!canEdit && !canDelete && (
                        <span className="text-gray-400 text-xs">View Only</span>
                      )}
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Add/Edit Student Wizard */}
      <AddStudentWizard 
        isOpen={isModalOpen} 
        onClose={handleCloseModal} 
        onStudentSaved={fetchStudents} 
        editStudent={editStudent} 
      />

      {/* ID Card Modal */}
      {idCardStudent && (
        <StudentIdCard 
          student={idCardStudent} 
          onClose={() => setIdCardStudent(null)} 
        />
      )}

      {/* Manage Student Fees Modal */}
      {feeStudent && (
        <ManageStudentFees 
          isOpen={!!feeStudent} 
          onClose={() => setFeeStudent(null)} 
          studentId={feeStudent.id} 
          studentName={`${feeStudent.firstName} ${feeStudent.lastName}`}
          onFeesUpdated={() => {}} 
        />
      )}
    </div>
  );
}