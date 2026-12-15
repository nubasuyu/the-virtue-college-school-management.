import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { EmailService } from '../email/email.service';

@Injectable()
export class AttendanceService {
  constructor(
    private prisma: PrismaService,
    private emailService: EmailService
  ) {}

  // ==========================================
  // QR CODE SCANNING ATTENDANCE (ROBUST VERSION)
  // ==========================================
  async markAttendanceByAdmissionNo(tenantId: string, admissionNo: string) {
    console.log(`[ATTENDANCE] Starting scan for admissionNo: ${admissionNo}`);

    // 1. Find student by admission number and tenant
    const student = await this.prisma.student.findFirst({
      where: { admissionNo, tenantId },
      include: { currentClass: true }
    });

    if (!student) {
      return { success: false, message: 'Student not found. Please check the ID card.' };
    }

    // 2. Get today's date boundaries (midnight to midnight)
    const now = new Date();
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);

    // 3. Determine Session (Morning vs Afternoon) — cutoff 12:00 PM
    const currentHour = now.getHours();
    const isMorningSession = currentHour < 12;
    const sessionName = isMorningSession ? 'MORNING' : 'AFTERNOON';

    // Status: late only if it's a morning scan after 8:00 AM
    const status = (isMorningSession && currentHour >= 8) ? 'LATE' : 'PRESENT';

    console.log(`[ATTENDANCE] Student: ${student.firstName} | Session: ${sessionName} | Time: ${now.toLocaleTimeString()}`);

    // 4. Check for existing attendance record for today
    let attendance = await this.prisma.attendance.findFirst({
      where: {
        tenantId,
        studentId: student.id,
        date: { gte: today, lt: tomorrow },
      },
    });

    // 👇 Track what THIS scan did, so we know which email to send
    let isArrivalEmail = false;
    let isDepartureEmail = false;

    // 5. Logic for Creating or Updating the Record
    if (attendance) {
      // RECORD EXISTS FOR TODAY
      if (isMorningSession) {
        // MORNING SCAN
        if (attendance.checkInTime) {
          return {
            success: false,
            message: `Morning attendance already marked for ${student.firstName} at ${attendance.checkInTime.toLocaleTimeString()}.`
          };
        }
        // Update existing record with check-in time
        attendance = await this.prisma.attendance.update({
          where: { id: attendance.id },
          data: { checkInTime: now, status: status as any },
          include: { student: true, class: true }
        });
        isArrivalEmail = true; // first scan of the day
      } else {
        // AFTERNOON SCAN
        if (attendance.checkOutTime) {
          return {
            success: false,
            message: `Afternoon attendance already marked for ${student.firstName} at ${attendance.checkOutTime.toLocaleTimeString()}.`
          };
        }
        // Update existing record with check-out time
        attendance = await this.prisma.attendance.update({
          where: { id: attendance.id },
          data: { checkOutTime: now },
          include: { student: true, class: true }
        });
        isDepartureEmail = true; // second scan of the day
      }
    } else {
      // NO RECORD EXISTS FOR TODAY
      // This scan is treated as the ARRIVAL (first scan of the day), even if it happens in the afternoon.
      attendance = await this.prisma.attendance.create({
        data: {
          tenantId,
          studentId: student.id,
          classId: student.currentClassId,
          date: today,
          checkInTime: now,
          status: status as any,
        },
        include: { student: true, class: true }
      });
      isArrivalEmail = true;
    }

    // 6. EMAIL NOTIFICATION — fires on ARRIVAL (first scan) or DEPARTURE (second scan)
    if (isArrivalEmail || isDepartureEmail) {
      try {
        console.log(`[EMAIL] Searching for parents linked to student ID: ${student.id}`);

        const studentParents = await this.prisma.studentParent.findMany({
          where: { studentId: student.id },
          include: { parent: true }
        });

        console.log(`[EMAIL] Found ${studentParents.length} parent(s) for ${student.firstName}`);

        if (studentParents.length === 0) {
          console.warn(`[EMAIL] WARNING: No parents linked to this student in the database.`);
        }

        const subject = isArrivalEmail
          ? `✅ Attendance Alert: ${student.firstName} has arrived at school`
          : `🏠 Attendance Alert: ${student.firstName} has left school`;

        const body = isArrivalEmail
          ? `<p>Your child, <strong>${student.firstName} ${student.lastName}</strong>, has safely arrived at The Virtue College.</p>
             <ul style="list-style: none; padding: 0;">
               <li><strong>Time:</strong> ${now.toLocaleTimeString()}</li>
               <li><strong>Status:</strong> ${status}</li>
             </ul>`
          : `<p>Your child, <strong>${student.firstName} ${student.lastName}</strong>, has been marked as having left school.</p>
             <ul style="list-style: none; padding: 0;">
               <li><strong>Time:</strong> ${now.toLocaleTimeString()}</li>
             </ul>`;

        for (const link of studentParents) {
          console.log(`[EMAIL] Checking parent: ${link.parent.firstName} | Email: ${link.parent.email}`);

          if (link.parent.email) {
            console.log(`[EMAIL] Attempting to send ${isArrivalEmail ? 'ARRIVAL' : 'DEPARTURE'} email to ${link.parent.email}...`);

            await this.emailService.sendEmail(
              link.parent.email,
              subject,
              `
                <div style="font-family: Arial, sans-serif; color: #333;">
                  <h2 style="color: #2c5282;">Attendance Notification</h2>
                  <p>Dear ${link.parent.firstName || 'Parent'},</p>
                  ${body}
                  <p>Thank you for trusting us with your child's education.</p>
                </div>
              `
            );
            console.log(`[EMAIL] Successfully sent email to ${link.parent.email}`);
          } else {
            console.warn(`[EMAIL] Parent ${link.parent.firstName} has no email address saved.`);
          }
        }
      } catch (emailError) {
        console.error('[EMAIL] Failed to send parent notification:', emailError);
      }
    }

    return {
      success: true,
      message: `✅ ${sessionName} attendance marked successfully for ${student.firstName} ${student.lastName} (${status})`,
      data: attendance
    };
  }

  // ==========================================
  // BIOMETRIC / FINGERPRINT SCANNING
  // ==========================================
  async processBiometricScan(biometricId: string, deviceName?: string) {
    const student = await this.prisma.student.findFirst({ where: { biometricId } });
    const user = await this.prisma.user.findFirst({ where: { biometricId } });

    if (!student && !user) {
      throw new NotFoundException('Fingerprint not recognized. Please enroll first.');
    }

    const isStudent = !!student;
    const personId = isStudent ? student!.id : user!.id;
    const classId = isStudent ? student!.currentClassId : null;
    const tenantId = isStudent ? student!.tenantId : user!.tenantId;

    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);

    const now = new Date();
    const currentHour = now.getHours();
    const isMorningSession = currentHour < 12;
    const status = currentHour >= 9 ? 'LATE' : 'PRESENT';

    let attendance = await this.prisma.attendance.findFirst({
      where: {
        tenantId,
        date: { gte: today, lt: tomorrow },
        ...(isStudent ? { studentId: personId } : { userId: personId }),
      },
    });

    if (!attendance) {
      // First scan of the day
      attendance = await this.prisma.attendance.create({
        data: {
          tenantId,
          studentId: isStudent ? personId : null,
          userId: isStudent ? null : personId,
          classId,
          date: today,
          checkInTime: now,
          status: status as any,
          biometricId,
          deviceName,
        },
        include: {
          student: isStudent ? true : undefined,
          user: isStudent ? undefined : true,
          class: true,
        }
      });
      return { message: 'Check-in successful', status: attendance.status, type: 'CHECK_IN', data: attendance };
    } else {
      // Record exists
      if (isMorningSession) {
        if (attendance.checkInTime) {
          return { message: 'Already checked in for this morning', type: 'ALREADY_DONE', data: attendance };
        }
        attendance = await this.prisma.attendance.update({
          where: { id: attendance.id },
          data: { checkInTime: now, status: status as any, deviceName: deviceName || attendance.deviceName },
          include: { student: isStudent ? true : undefined, user: isStudent ? undefined : true, class: true }
        });
        return { message: 'Check-in successful', status: attendance.status, type: 'CHECK_IN', data: attendance };
      } else {
        if (attendance.checkOutTime) {
          return { message: 'Already checked out for today', type: 'ALREADY_DONE', data: attendance };
        }
        attendance = await this.prisma.attendance.update({
          where: { id: attendance.id },
          data: { checkOutTime: now, deviceName: deviceName || attendance.deviceName },
          include: { student: isStudent ? true : undefined, user: isStudent ? undefined : true, class: true }
        });
        return { message: 'Check-out successful', type: 'CHECK_OUT', data: attendance };
      }
    }
  }

  // ==========================================
  // MANUAL ATTENDANCE MARKING (Web Interface)
  // ==========================================
  async markAttendance(tenantId: string, data: any) {
    const { studentId, userId, classId, date, status, notes } = data;
    const targetDate = new Date(date);
    targetDate.setHours(0, 0, 0, 0);

    const existing = await this.prisma.attendance.findFirst({
      where: {
        tenantId,
        date: targetDate,
        ...(studentId ? { studentId } : { userId }),
      },
    });

    if (existing) {
      return this.prisma.attendance.update({
        where: { id: existing.id },
        data: { status, notes },
        include: {
          student: studentId ? true : undefined,
          user: userId ? true : undefined,
          class: true,
        },
      });
    } else {
      return this.prisma.attendance.create({
        data: {
          tenantId,
          studentId: studentId || null,
          userId: userId || null,
          classId: classId || null,
          date: targetDate,
          status,
          notes,
        },
        include: {
          student: studentId ? true : undefined,
          user: userId ? true : undefined,
          class: true,
        },
      });
    }
  }

  // ==========================================
  // FETCHING ATTENDANCE RECORDS
  // ==========================================
  async getClassAttendance(tenantId: string, classId: string, date: string) {
    const targetDate = new Date(date);
    targetDate.setHours(0, 0, 0, 0);
    const tomorrow = new Date(targetDate);
    tomorrow.setDate(tomorrow.getDate() + 1);

    return this.prisma.attendance.findMany({
      where: {
        tenantId,
        classId,
        date: { gte: targetDate, lt: tomorrow },
      },
      include: { student: true },
      orderBy: { student: { firstName: 'asc' } },
    });
  }

  async getStaffAttendance(tenantId: string, date: string) {
    const targetDate = new Date(date);
    targetDate.setHours(0, 0, 0, 0);
    const tomorrow = new Date(targetDate);
    tomorrow.setDate(tomorrow.getDate() + 1);

    return this.prisma.attendance.findMany({
      where: {
        tenantId,
        userId: { not: null },
        date: { gte: targetDate, lt: tomorrow },
      },
      include: { user: true },
      orderBy: { user: { firstName: 'asc' } },
    });
  }

  async getStudentAttendance(tenantId: string, studentId: string) {
    return this.prisma.attendance.findMany({
      where: { tenantId, studentId },
      include: { class: true },
      orderBy: { date: 'desc' },
    });
  }

  async getUserAttendance(tenantId: string, userId: string) {
    return this.prisma.attendance.findMany({
      where: { tenantId, userId },
      include: { user: true },
      orderBy: { date: 'desc' },
    });
  }
}