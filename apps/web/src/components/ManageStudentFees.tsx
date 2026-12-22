import { useState, useEffect } from 'react';
import { CheckCircle, DollarSign, Edit2, X } from 'lucide-react';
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
  
  // State for the "Edit/Apply" modal row
  const [activeEditId, setActiveEditId] = useState<string | null>(null);
  const [editAmount, setEditAmount] = useState(0);
  const [editDiscount, setEditDiscount] = useState(0);

  useEffect(() => {
    if (isOpen) fetchFees();
  }, [isOpen, studentId]);

  const fetchFees = async () => {
    setLoading(true);
    try {
      const structuresRes = await api.get('/fees/structure');
      const allStructures = structuresRes.data || [];

      const breakdownRes = await api.get(`/fees/student/${studentId}/breakdown`);
      const studentBreakdown = breakdownRes.data.breakdown || [];

      const mergedFees = allStructures.map((structure: any) => {
        const studentRecord = studentBreakdown.find((b: any) => b.feeStructureId === structure.id || b.name === structure.name);
        return {
          id: structure.id,
          name: structure.name,
          category: structure.category || 'General',
          baseAmount: structure.amount,
          finalAmount: studentRecord ? studentRecord.finalAmount : structure.amount,
          isActive: studentRecord ? studentRecord.isActive : false,
          discount: studentRecord ? studentRecord.discount : 0,
        };
      });

      setFees(mergedFees);
      const total = mergedFees.reduce((sum: number, fee: any) => sum + (fee.isActive ? fee.finalAmount : 0), 0);
      setTotalDue(total);
    } catch (err) {
      console.error('Failed to fetch fees', err);
    } finally {
      setLoading(false);
    }
  };

  const handleOpenEdit = (fee: any) => {
    setActiveEditId(fee.id);
    setEditAmount(fee.baseAmount); // Default to structure amount
    setEditDiscount(fee.discount || 0);
  };

  const handleSaveFee = async (feeId: string) => {
    try {
      // Calculate final amount
      const final = editAmount - editDiscount;
      
      await api.post(`/fees/student/${studentId}/fee/${feeId}/toggle`, {
        isActive: true, // We are applying it
        amount: editAmount,
        discount: editDiscount,
        finalAmount: final
      });
      
      setActiveEditId(null);
      fetchFees();
      onFeesUpdated();
    } catch (err) {
      alert('Failed to update fee. (Note: Backend must accept amount/discount in toggle payload)');
    }
  };

  const handleWaive = async (feeId: string) => {
    try {
      await api.post(`/fees/student/${studentId}/fee/${feeId}/toggle`, { isActive: false });
      fetchFees();
      onFeesUpdated();
    } catch (err) {
      alert('Failed to waive fee.');
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
      <div className="bg-white rounded-xl shadow-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto">
        <div className="p-6 border-b border-gray-200 flex justify-between items-center sticky top-0 bg-white z-10">
          <div>
            <h3 className="text-xl font-bold text-brown-800">Manage Fees: {studentName}</h3>
            <p className="text-sm text-gray-500">Apply fees, set opening balances (Arrears), and add discounts.</p>
          </div>
          <button onClick={onClose} className="text-gray-500 hover:text-gray-700 text-2xl">&times;</button>
        </div>

        <div className="p-6">
          {loading ? (
            <div className="text-center py-8 text-gray-500">Loading...</div>
          ) : (
            <div className="space-y-3 mb-6">
              {fees.map((fee: any) => (
                <div key={fee.id} className={`p-4 rounded-lg border transition-all ${fee.isActive ? 'bg-cream-50 border-brown-800/30' : 'bg-gray-50 border-gray-200'}`}>
                  
                  {/* Standard View */}
                  {activeEditId !== fee.id && (
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <div className={`w-6 h-6 rounded-full border-2 flex items-center justify-center ${fee.isActive ? 'border-green-600 bg-green-600' : 'border-gray-300'}`}>
                          {fee.isActive && <CheckCircle className="w-4 h-4 text-white" />}
                        </div>
                        <div>
                          <p className="font-semibold text-gray-800">{fee.name}</p>
                          <p className="text-xs text-gray-500">{fee.category}</p>
                        </div>
                      </div>
                      
                      <div className="text-right flex items-center gap-4">
                        <div>
                          <p className={`font-bold text-lg ${fee.isActive ? 'text-brown-800' : 'text-gray-400'}`}>
                            ₦{fee.finalAmount.toLocaleString()}
                          </p>
                          {fee.discount > 0 && <p className="text-xs text-green-600">Discount: ₦{fee.discount}</p>}
                        </div>
                        {fee.isActive ? (
                          <div className="flex gap-2">
                            <button onClick={() => handleOpenEdit(fee)} className="text-blue-600 hover:bg-blue-50 p-2 rounded"><Edit2 size={16} /></button>
                            <button onClick={() => handleWaive(fee.id)} className="text-red-600 hover:bg-red-50 p-2 rounded text-xs font-bold">WAIVE</button>
                          </div>
                        ) : (
                          <button onClick={() => handleOpenEdit(fee)} className="bg-brown-800 text-cream-50 px-4 py-2 rounded-lg text-sm font-bold hover:bg-brown-900">APPLY FEE</button>
                        )}
                      </div>
                    </div>
                  )}

                  {/* Edit/Apply View (For Arrears & Discounts) */}
                  {activeEditId === fee.id && (
                    <div className="bg-white p-4 rounded border border-brown-800 shadow-sm">
                      <div className="flex justify-between items-center mb-3">
                        <h4 className="font-bold text-brown-800">Configure: {fee.name}</h4>
                        <button onClick={() => setActiveEditId(null)}><X size={18} /></button>
                      </div>
                      <div className="grid grid-cols-2 gap-4 mb-4">
                        <div>
                          <label className="block text-xs font-bold text-gray-600 mb-1">Base Amount (₦)</label>
                          <input type="number" value={editAmount} onChange={e => setEditAmount(Number(e.target.value))} className="w-full border p-2 rounded" />
                        </div>
                        <div>
                          <label className="block text-xs font-bold text-gray-600 mb-1">Discount (₦)</label>
                          <input type="number" value={editDiscount} onChange={e => setEditDiscount(Number(e.target.value))} className="w-full border p-2 rounded" />
                        </div>
                      </div>
                      <div className="flex justify-between items-center bg-gray-100 p-3 rounded mb-4">
                        <span className="font-semibold">Final Amount:</span>
                        <span className="font-bold text-xl text-brown-800">₦{(editAmount - editDiscount).toLocaleString()}</span>
                      </div>
                      <button onClick={() => handleSaveFee(fee.id)} className="w-full bg-green-600 text-white py-2 rounded font-bold hover:bg-green-700">
                        Save & Apply Fee
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}

          <div className="border-t pt-4 flex justify-between items-center bg-brown-800 text-cream-50 p-4 rounded-lg shadow-md">
            <span className="font-bold text-lg flex items-center gap-2"><DollarSign className="w-5 h-5" /> Total Due:</span>
            <span className="font-bold text-2xl">₦{totalDue.toLocaleString()}</span>
          </div>
        </div>
      </div>
    </div>
  );
}