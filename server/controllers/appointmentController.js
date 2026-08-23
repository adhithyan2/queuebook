const Appointment = require('../models/Appointment');
const Queue = require('../models/Queue');
const Business = require('../models/Business');
const User = require('../models/User');
const { getTodayRange, generateTokenNumber } = require('../utils/helpers');
const { notifyUser, formatDate, createInAppNotification } = require('../services/notificationService');
const { emitToBusiness } = require('../socket/queueHandler');

const CHECKIN_WINDOW_MINUTES = 15;

exports.createAppointment = async (req, res, next) => {
  try {
    const { business, service, date, timeSlot, notes } = req.body;

    const tokenNumber = await generateTokenNumber(Queue, business);
    const businessDoc = await Business.findById(business).select('name avgServiceTime owner payments services');

    const requirePayment = Boolean(businessDoc?.payments?.requirePayment);
    let advanceAmount = Number(businessDoc?.payments?.advanceAmount) || 0;
    if (requirePayment && businessDoc.payments?.advanceType === 'percentage') {
      const matchedService = (businessDoc.services || []).find(
        (s) => String(s.name).trim().toLowerCase() === String(service).trim().toLowerCase()
      );
      const servicePrice = Number(matchedService?.price) || 0;
      advanceAmount = Math.round((servicePrice * advanceAmount) / 100);
    }

    const appointment = await Appointment.create({
      user: req.user._id,
      business,
      service,
      date,
      timeSlot,
      notes,
      status: 'confirmed',
      tokenNumber,
      advanceAmount,
      amount: advanceAmount,
    });

    await notifyUser({
      user: req.user,
      business: businessDoc,
      queue: null,
      appointment: appointment._id,
      type: 'booking_confirmed',
      templateData: {
        businessName: businessDoc?.name || 'the business',
        tokenNumber,
        peopleAhead: 0,
        waitTime: 0,
      },
    });

    if (businessDoc?.owner) {
      await createInAppNotification({
        user: { _id: businessDoc.owner },
        title: 'New booking received',
        message: `${req.user.name} booked ${service}${timeSlot ? ' at ' + timeSlot : ''} -- Token ${tokenNumber}`,
        type: 'appointment',
        data: {
          business: businessDoc._id,
          appointment: appointment._id,
          type: 'booking_confirmed',
        },
      });
      emitToBusiness(businessDoc._id, 'booking-notification', {
        message: 'New booking received',
        timestamp: new Date(),
      });
    }

    res.status(201).json({
      appointment,
      payment: {
        required: requirePayment,
        advanceAmount,
        paymentMode: businessDoc?.payments?.paymentMode || 'both',
        upiId: businessDoc?.payments?.upiId || '',
        paymentQr: businessDoc?.payments?.paymentQr || '',
      },
    });
  } catch (error) {
    next(error);
  }
};

exports.getAppointments = async (req, res, next) => {
  try {
    const appointments = await Appointment.find({ user: req.user._id })
      .populate('business', 'name category')
      .sort({ date: -1 });
    res.json({ appointments });
  } catch (error) {
    next(error);
  }
};

exports.getAppointment = async (req, res, next) => {
  try {
    const appointment = await Appointment.findById(req.params.id)
      .populate('business', 'name category address')
      .populate('user', 'name email');
    if (!appointment) {
      return res.status(404).json({ message: 'Appointment not found' });
    }
    const isOwner = appointment.user?._id?.toString() === req.user._id.toString();
    const isBusinessOwner = req.user.role === 'business' &&
      (await Business.exists({ _id: appointment.business, owner: req.user._id }));
    if (!isOwner && !isBusinessOwner && req.user.role !== 'admin') {
      return res.status(403).json({ message: 'Not authorized' });
    }
    res.json({ appointment });
  } catch (error) {
    next(error);
  }
};

exports.cancelAppointment = async (req, res, next) => {
  try {
    const appointment = await Appointment.findById(req.params.id);
    if (!appointment) {
      return res.status(404).json({ message: 'Appointment not found' });
    }

    const businessDoc = await Business.findById(appointment.business).select('name owner');
    const isOwner = appointment.user.toString() === req.user._id.toString();
    const isBusinessOwner = businessDoc && businessDoc.owner?.toString() === req.user._id.toString();
    if (!isOwner && !isBusinessOwner) {
      return res.status(403).json({ message: 'Not authorized' });
    }

    appointment.status = 'cancelled';
    await appointment.save();

    const queue = await Queue.findOneAndUpdate(
      { appointment: req.params.id },
      { status: 'cancelled' },
      { new: true }
    );

    const customer = await User.findById(appointment.user);
    await notifyUser({
      user: customer,
      business: businessDoc,
      queue,
      appointment: appointment._id,
      type: 'cancelled',
      templateData: {
        businessName: businessDoc?.name || 'the business',
        tokenNumber: queue?.tokenNumber || appointment.tokenNumber,
      },
    });

    res.json({ appointment });
  } catch (error) {
    next(error);
  }
};

exports.rescheduleAppointment = async (req, res, next) => {
  try {
    const { date, timeSlot } = req.body;
    const appointment = await Appointment.findById(req.params.id);

    if (!appointment) {
      return res.status(404).json({ message: 'Appointment not found' });
    }
    const isOwner = appointment.user.toString() === req.user._id.toString();
    if (!isOwner) {
      return res.status(403).json({ message: 'Not authorized' });
    }
    if (['cancelled', 'completed', 'checked_in', 'check_in_requested', 'skipped'].includes(appointment.status)) {
      return res.status(400).json({ message: 'Cannot reschedule a ' + appointment.status + ' appointment' });
    }

    const queue = await Queue.findOne({ appointment: appointment._id });
    if (queue && ['waiting', 'called'].includes(queue.status)) {
      return res.status(400).json({ message: 'Cannot reschedule while in the active queue' });
    }

    appointment.date = date || appointment.date;
    appointment.timeSlot = timeSlot || appointment.timeSlot;
    appointment.status = 'confirmed';
    await appointment.save();

    if (queue && ['waiting', 'completed'].includes(queue.status)) {
      const { start: todayStart } = getTodayRange();
      const newDateObj = new Date(date || appointment.date);
      newDateObj.setHours(0, 0, 0, 0);
      const isReschedulingToToday = newDateObj.getTime() === todayStart.getTime();
      if (isReschedulingToToday) {
        queue.queueDate = todayStart;
        queue.status = 'waiting';
        queue.calledAt = undefined;
        await queue.save();
      } else {
        queue.status = 'cancelled';
        await queue.save();
      }
    }

    const businessDoc = await Business.findById(appointment.business).select('name');
    await notifyUser({
      user: req.user,
      business: businessDoc,
      queue,
      appointment: appointment._id,
      type: 'rescheduled',
      templateData: {
        businessName: businessDoc?.name || 'the business',
        date: formatDate(appointment.date),
        timeSlot: appointment.timeSlot,
      },
    });

    res.json({ appointment });
  } catch (error) {
    next(error);
  }
};

exports.checkinAppointment = async (req, res, next) => {
  try {
    const appointment = await Appointment.findById(req.params.id).populate('business', 'name avgServiceTime owner');
    if (!appointment) {
      return res.status(404).json({ message: 'Appointment not found' });
    }

    const isOwner = appointment.user.toString() === req.user._id.toString();
    if (!isOwner) {
      return res.status(403).json({ message: 'Not authorized' });
    }

    if (appointment.status === 'cancelled') {
      return res.status(400).json({ message: 'Cannot check in to a cancelled appointment' });
    }
    if (appointment.status === 'completed') {
      return res.status(400).json({ message: 'Appointment already completed' });
    }
    if (appointment.status === 'skipped') {
      return res.status(400).json({ message: 'This appointment was skipped' });
    }
    if (appointment.status === 'check_in_requested') {
      return res.status(400).json({ message: 'Check-in request already sent. Waiting for business approval.' });
    }
    if (appointment.status === 'checked_in') {
      return res.status(400).json({ message: 'Already checked in' });
    }

    const { start, end } = getTodayRange();
    const appointmentDate = new Date(appointment.date);
    appointmentDate.setHours(0, 0, 0, 0);
    const isToday = appointmentDate.getTime() === start.getTime();

    if (!isToday) {
      return res.status(400).json({
        message: 'Check-in is available on ' + appointment.date.toISOString().split('T')[0] + ' (appointment date)',
      });
    }

    if (appointment.timeSlot) {
      const parts = appointment.timeSlot.split(':').map(Number);
      const slotMinutes = parts[0] * 60 + parts[1];
      const now = new Date();
      const currentMinutes = now.getHours() * 60 + now.getMinutes();

      if (currentMinutes < slotMinutes - CHECKIN_WINDOW_MINUTES) {
        const opensMin = slotMinutes - CHECKIN_WINDOW_MINUTES;
        const opensH = String(Math.floor(opensMin / 60)).padStart(2, '0');
        const opensM = String(opensMin % 60).padStart(2, '0');
        return res.status(400).json({
          message: 'Check-in for this appointment opens at ' + opensH + ':' + opensM + '. Please arrive around your appointment time.',
        });
      }
    }

    appointment.status = 'check_in_requested';
    appointment.checkInRequestedAt = new Date();
    await appointment.save();

    const businessDoc = appointment.business;

    if (businessDoc?.owner) {
      await createInAppNotification({
        user: { _id: businessDoc.owner },
        title: 'Check-in request',
        message: req.user.name + ' requested check-in (Token ' + appointment.tokenNumber + ', ' + appointment.service + ')',
        type: 'appointment',
        data: {
          business: businessDoc._id,
          appointment: appointment._id,
          type: 'check_in_requested',
        },
      });
      emitToBusiness(businessDoc._id, 'booking-notification', {
        message: 'New check-in request',
        timestamp: new Date(),
      });
      emitToBusiness(businessDoc._id, 'queue-refresh', { refresh: true, timestamp: new Date() });
    }

    res.json({ appointment, message: 'Check-in request sent. Waiting for business approval.' });
  } catch (error) {
    next(error);
  }
};
