import { Injectable, NotFoundException, ForbiddenException, OnModuleInit } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class FeesService implements OnModuleInit {
  constructor(private prisma: PrismaService) {}

  async onModuleInit() {
    try {
      await this.prisma.$executeRawUnsafe(`ALTER TABLE "FeeStructure" ALTER COLUMN "termId" DROP NOT NULL;`);
      await this.prisma.$executeRawUnsafe(`ALTER TABLE "FeeStructure" ALTER COLUMN "classId" DROP NOT NULL;`);
      console.log('✅ Successfully fixed database constraints for FeeStructure!');
    } catch (e) {
      // Ignore error if the columns are already nullable
    }
  }

  async createFeeStructure(tenantId: string, data: any) {
    const { classId, termId, ...rest } = data;
    return this.prisma.feeStructure.create({
      data: {
        ...rest,
        tenantId,
        description: data.description || 'General Fee', 
        class: classId ? { connect: { id: classId } } : undefined,
        term: termId ? { connect: { id: termId } } : undefined,
      },
      include: { class: true, term: true },
    });
  }

  async getFeeStructures(tenantId: string, classId?: string, termId?: string) {
    const where: any = { tenantId };
    if (classId) where.classId = classId;
    if (termId) where.termId = termId;
    return this.prisma.feeStructure.findMany({ where, include: { class: true, term: true } });
  }

  async getFeeStructure(tenantId: string, id: string) {
    const fee = await this.prisma.feeStructure.findUnique({ where: { id }, include: { class: true, term: true } });
    if (!fee) throw new NotFoundException('Fee structure not found');
    if (fee.tenantId !== tenantId) throw new ForbiddenException('Access denied');
    return fee;
  }

  async updateFeeStructure(tenantId: string, id: string, data: any) {
    await this.getFeeStructure(tenantId, id);
    const { classId, termId, ...rest } = data;
    return this.prisma.feeStructure.update({
      where: { id },
      data: { ...rest, description: data.description || 'General Fee', class: classId ? { connect: { id: classId } } : undefined, term: termId ? { connect: { id: termId } } : undefined },
      include: { class: true, term: true },
    });
  }

  async deleteFeeStructure(tenantId: string, id: string) {
    await this.getFeeStructure(tenantId, id);
    return this.prisma.feeStructure.delete({ where: { id } });
  }

  async recordPayment(tenantId: string, data: any) {
    const { studentId, feeStructureId, ...rest } = data;
    return this.prisma.payment.create({
      data: { 
        ...rest, 
        tenantId, 
        amount: parseFloat(data.amount), 
        paymentMethod: data.paymentMethod || 'CASH', 
        student: studentId ? { connect: { id: studentId } } : undefined, 
        feeStructure: feeStructureId ? { connect: { id: feeStructureId } } : undefined 
      },
      include: { student: true, feeStructure: true },
    });
  }

  async getStudentPayments(tenantId: string, studentId: string) {
    return this.prisma.payment.findMany({ where: { tenantId, studentId }, include: { feeStructure: true }, orderBy: { createdAt: 'desc' } });
  }

  async getAllPayments(tenantId: string) {
    return this.prisma.payment.findMany({ where: { tenantId }, include: { student: true, feeStructure: true }, orderBy: { createdAt: 'desc' } });
  }

  // ==========================================
  // 👇 UPDATED: PERSONALIZED STUDENT FEES (Supports Arrears & Discounts)
  // ==========================================

  async getStudentFeeBreakdown(tenantId: string, studentId: string) {
    const student = await this.prisma.student.findUnique({
      where: { id: studentId, tenantId },
      include: { currentClass: true }
    });

    if (!student) {
      throw new NotFoundException('Student not found');
    }

    // Get all fee structures for the tenant (so frontend can show all options)
    // Optional: Filter by class if you only want class-specific fees to show by default
    const defaultFees = await this.prisma.feeStructure.findMany({
      where: { tenantId } 
    });

    const studentFees = await this.prisma.studentFee.findMany({
      where: { studentId },
    });

    const breakdown = defaultFees.map(defaultFee => {
      const customFee = studentFees.find(sf => sf.feeStructureId === defaultFee.id);
      const isWaived = customFee?.isWaived ?? false;
      
      // Calculate final amount: Custom Amount (if exists) minus Discount
      const baseAmount = customFee?.amount ?? defaultFee.amount;
      const discount = customFee?.discount ?? 0;
      const finalAmount = isWaived ? 0 : (baseAmount - discount);

      return {
        id: defaultFee.id,
        feeStructureId: defaultFee.id, // For frontend matching
        name: defaultFee.name,
        category: defaultFee.category || 'GENERAL',
        isOptional: defaultFee.isOptional,
        amount: baseAmount,
        discount: discount,
        isWaived: isWaived,
        isActive: !isWaived,
        finalAmount: finalAmount
      };
    });

    const totalDue = breakdown.reduce((sum, fee: any) => sum + fee.finalAmount, 0);
    return { breakdown, totalDue };
  }

  // 👇 UPDATED: Accepts amount and discount for Arrears/Custom Fees
  async toggleStudentFee(tenantId: string, studentId: string, feeStructureId: string, dto: any) {
    const student = await this.prisma.student.findUnique({ where: { id: studentId, tenantId } });
    if (!student) throw new NotFoundException('Student not found');

    const feeStructure = await this.prisma.feeStructure.findUnique({ where: { id: feeStructureId } });
    if (!feeStructure) throw new NotFoundException('Fee structure not found');

    // Determine values: Use DTO values if provided, otherwise fallback to structure defaults
    const amountToSave = dto.amount ?? feeStructure.amount;
    const discountToSave = dto.discount ?? 0;
    const finalAmount = dto.isActive ? (amountToSave - discountToSave) : 0;

    return this.prisma.studentFee.upsert({
      where: { studentId_feeStructureId: { studentId, feeStructureId } },
      update: {
        isWaived: !dto.isActive,
        amount: amountToSave,
        discount: discountToSave,
        finalAmount: finalAmount,
      },
      create: {
        studentId,
        feeStructureId,
        isWaived: !dto.isActive,
        amount: amountToSave,
        discount: discountToSave,
        finalAmount: finalAmount,
      }
    });
  }

  // ==========================================
  // 👇 UPDATED: PARENT FEE SUMMARY (Respects Discounts & Arrears)
  // ==========================================
  async getStudentFeeSummary(tenantId: string, studentId: string) {
    const student = await this.prisma.student.findUnique({
      where: { id: studentId, tenantId },
      select: { id: true, firstName: true, lastName: true, admissionNo: true, currentClassId: true }
    });

    if (!student) throw new NotFoundException('Student not found');

    const studentFees = await this.prisma.studentFee.findMany({ 
      where: { studentId, isWaived: false }, // Only count active fees
      include: { feeStructure: true } 
    });
    
    const payments = await this.prisma.payment.findMany({ 
      where: { tenantId, studentId }, 
      orderBy: { paymentDate: 'desc' }, 
      include: { feeStructure: true } 
    });

    // Calculate total expected from the StudentFee records (which now hold the custom amounts)
    const totalExpected = studentFees.reduce((sum, sf) => sum + (sf.finalAmount || 0), 0);
    const totalPaid = payments.reduce((sum, payment) => sum + payment.amount, 0);
    const balance = Math.max(0, totalExpected - totalPaid);

    return {
      student: { id: student.id, name: `${student.firstName} ${student.lastName}`, admissionNo: student.admissionNo },
      fees: studentFees,
      payments,
      summary: { totalExpected, totalPaid, balance }
    };
  }
}