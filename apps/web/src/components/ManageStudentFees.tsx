import { useState, useEffect } from 'react';
import { CheckCircle, DollarSign } from 'lucide-react';
import api from '../lib/axios';

interface ManageStudentFeesProps {
  isOpen: boolean;
  onClose: () => void;
  studentId: string;
  studentName: string;
  onFeesUpdated: () => void;
}

export default function ManageStudentFees({ isOpen, onClose, studentId, studentName, onFeesUpdated }: ManageStudentFeesProps) {
  const [fees, setFees] = useState<any[]>([]);
  const [totalDue, setTotalDue] = useState(0);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (isOpen) fetchFees();
  }, [isOpen, studentId]);

  const fetchFees = async () => {
    setLoading(true);
    try {
      // 1. Fetch all Fee Structures you have created globally
      const structuresRes = await api.get('/fees/structure');
      const allStructures = structuresRes.data || [];

      // 2. Fetch the specific breakdown for this student (to see what is currently active)
      const breakdownRes = await api.get(`/fees/student/${studentId}/breakdown`);
      const studentBreakdown = breakdownRes.data.breakdown || [];

      // 3. MERGE them: Show every created fee, but mark the student's specific status
      const mergedFees = allStructures.map((structure: any) => {
        // Find if this student already has a record for this fee
        const studentRecord = studentBreakdown.find((b: any) => b.feeStructureId === structure.id || b.name === structure.name);
        
        return {
          id: structure.id, // Use the Structure ID for the toggle endpoint
          name: structure.name,
          category: structure.category || 'General',
          finalAmount: studentRecord ? studentRecord.finalAmount : structure.amount,
          isActive: studentRecord ? studentRecord.isActive : false, // Default to false if not assigned yet
          isOptional: structure.isOptional || false,
        };
      });

      setFees(mergedFees);
      
      // Calculate total of only ACTIVE fees
      const total = mergedFees.reduce((sum: number, fee: any) => sum + (fee.isActive ? fee.finalAmount : 0), 0);
      setTotalDue(total);

    } catch (err) {
      console.error('Failed to fetch fees', err);
    } finally {
      setLoading(false);
    }
  };

  const handleToggle = async (feeStructureId: string, isCurrentlyActive: boolean) => {
    try {
      // We use the Structure ID here. The backend should handle creating the link if it doesn't exist.
      await api.post(`/fees/student/${studentId}/fee/${feeStructureId}/toggle`, {
        isActive: !isCurrentlyActive
      });
      fetchFees(); // Refresh to show new status and total
      onFeesUpdated();
    } catch (err) {
      alert('Failed to update fee. Ensure the backend supports toggling unassigned fees.');
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
      <div className="bg-white rounded-xl shadow-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto">
        <div className="p-6 border-b border-gray-200 flex justify-between items-center sticky top-0 bg-white z-10">
          <div>
            <h3 className="text-xl font-bold text-brown-800">Manage Fees: {studentName}</h3>
            <p className="text-sm text-gray-500">Select (Apply) or Deselect (Waive) any fee from your created Fee Structures.</p>
          </div>
          <button onClick={onClose} className="text-gray-500 hover:text-gray-700 text-2xl">&times;</button>
        </div>

        <div className="p-6">
          {loading ? (
            <div className="text-center py-8 text-gray-500 flex flex-col items-center gap-2">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-brown-800"></div>
              Loading fee structures...
            </div>
          ) : (
            <>
              <div className="space-y-3 mb-6">
                {fees.length === 0 ? (
                  <p className="text-gray-500 text-center py-4">No fee structures created yet. Go to Fee Settings to create fees.</p>
                ) : (
                  fees.map((fee: any) => {
                    return (
                      <div key={fee.id} className={`flex items-center justify-between p-4 rounded-lg border transition-all ${fee.isActive ? 'bg-cream-50 border-brown-800/30 shadow-sm' : 'bg-gray-50 border-gray-200 opacity-80 hover:opacity-100'}`}>
                        <div className="flex items-center gap-3">
                          <button 
                            onClick={() => handleToggle(fee.id, fee.isActive)}
                            className={`w-6 h-6 rounded-full border-2 flex items-center justify-center transition ${fee.isActive ? 'border-green-600 bg-green-600' : 'border-gray-300 bg-white'}`}
                          >
                            {fee.isActive && <CheckCircle className="w-4 h-4 text-white" />}
                          </button>
                          <div>
                            <p className="font-semibold text-gray-800">{fee.name}</p>
                            <p className="text-xs text-gray-500 uppercase tracking-wide">
                              {fee.category} {fee.isOptional && <span className="text-blue-600 font-medium">(Optional)</span>}
                            </p>
                          </div>
                        </div>
                        
                        <div className="text-right">
                          <p className={`font-bold text-lg ${fee.isActive ? 'text-brown-800' : 'text-gray-400'}`}>
                            ₦{fee.finalAmount.toLocaleString()}
                          </p>
                          <button 
                            onClick={() => handleToggle(fee.id, fee.isActive)}
                            className={`text-xs font-medium mt-1 px-2 py-1 rounded ${fee.isActive ? 'text-red-600 bg-red-50 hover:bg-red-100' : 'text-green-600 bg-green-50 hover:bg-green-100'}`}
                          >
                            {fee.isActive ? 'Waive Fee' : 'Apply Fee'}
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              <div className="border-t pt-4 flex justify-between items-center bg-brown-800 text-cream-50 p-4 rounded-lg shadow-md">
                <span className="font-bold text-lg flex items-center gap-2">
                  <DollarSign className="w-5 h-5" /> Total Amount Due:
                </span>
                <span className="font-bold text-2xl">₦{totalDue.toLocaleString()}</span>
              </div>
            </>
          )}
        </div>

        <div className="p-6 border-t border-gray-200 bg-gray-50 flex justify-end">
          <button onClick={onClose} className="px-6 py-2 bg-brown-800 text-cream-50 rounded-lg hover:bg-brown-900 transition font-medium">
            Done
          </button>
        </div>
      </div>
    </div>
  );
}