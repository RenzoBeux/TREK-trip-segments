/**
 * English: the template for every other language, and the fallback for texts they
 * lack. How to translate, and how plurals work, is in README.md next to this file.
 */
export const en = {
  // Counts
  'legs.one': '{count} leg',
  'legs': '{count} legs',
  'days.one': '{count} day',
  'days': '{count} days',
  'places.one': '{count} place',
  'places': '{count} places',
  'notes.one': '{count} note',
  'notes': '{count} notes',
  'bookings.one': '{count} booking',
  'bookings': '{count} bookings',
  'stays.one': '{count} stay',
  'stays': '{count} stays',
  'nights.one': '{count} night',
  'nights': '{count} nights',

  // Days. The two short ones sit in calendar cells and the legend.
  'day': 'Day {day}',
  'dayRange': 'Day {from}–{to}',
  'dayShort': 'D{day}',
  'lengthShort': '{count}d',

  // Tab frame
  'loadingLegs': 'Loading legs...',
  'noTripData': 'No trip data available.',
  'thisTrip': 'This trip',
  'calendar': 'Calendar',
  'list': 'List',
  'addLeg': 'Add leg',
  'daysNotInLeg': '{count} not in a leg',

  // Calendar
  'travelDayTitle': 'Travel day: {from} → {to}',
  'notInAnyLeg': 'Not in any leg',
  'openLeg': 'Open {name}',
  'noDates': 'This trip has no dates yet, so days are shown by number.',
  'noDays': 'This trip has no days yet.',

  // List of legs
  'shortened': 'shortened',
  'outsideTrip': 'outside the trip',
  'daysGone': 'Days {from}-{to}, no longer in this trip',
  'hide': 'Hide',
  'details': 'Details',
  'edit': 'Edit',
  'delete': 'Delete',
  'uncovered.one': '{count} day is not in any leg: {ranges}.',
  'uncovered': '{count} days are not in any leg: {ranges}.',
  // {items} is "2 bookings", "1 stay" or "2 bookings and 1 stay".
  'unassigned.one': '{items} is not attached to a day, so it cannot belong to any leg.',
  'unassigned': '{items} are not attached to a day, so they cannot belong to any leg.',
  'noLegs': 'No legs yet',
  'noLegsNoDays': 'Add some days to the trip first, then split them into legs.',
  'noLegsHint': 'Split this trip into legs to see its schedule, bookings and stays one destination at a time.',
  'addFirstLeg': 'Add the first leg',

  // Leg panel
  'legOutsideTrip': 'This leg is outside the trip.',
  'close': 'Close',
  'collapseLeg': 'Collapse this leg',
  'loadingLeg': 'Loading this leg...',
  'scheduleHeading': 'Schedule',
  'scheduleEmpty': 'No days in this leg.',
  'bookingsHeading': 'Bookings',
  'bookingsEmpty': 'No bookings fall inside these days.',
  'staysHeading': 'Stays',
  'staysEmpty': 'No stays overlap these days.',
  'travelDayChip': 'travel day · {from} → {to}',
  'nothingPlanned': 'nothing planned',
  'nothingPlannedForDay': 'Nothing planned for this day.',
  'unnamedPlace': 'Unnamed place',
  'revealCode': 'Reveal booking code',
  'revealCodeLabel': 'Reveal booking code {code}',
  'confirmed': 'confirmed',
  'pending': 'pending',
  'inAnotherLeg': 'also in another leg',
  'checkIn': 'in {time}',
  'checkOut': 'out {time}',
  'unnamedStay': 'Stay',

  // Booking types: TREK's fixed list (RESERVATION_TYPES in its source)
  'bookingType.flight': 'flight',
  'bookingType.train': 'train',
  'bookingType.bus': 'bus',
  'bookingType.car': 'car',
  'bookingType.taxi': 'taxi',
  'bookingType.bicycle': 'bicycle',
  'bookingType.cruise': 'cruise',
  'bookingType.ferry': 'ferry',
  'bookingType.cable_car': 'cable car',
  'bookingType.transit': 'transit',
  'bookingType.transport_other': 'other transport',
  'bookingType.hotel': 'hotel',
  'bookingType.restaurant': 'restaurant',
  'bookingType.event': 'event',
  'bookingType.tour': 'tour',
  'bookingType.activity': 'activity',
  'bookingType.parking': 'parking',
  'bookingType.other': 'other',

  // Editor
  'newLeg': 'New leg',
  'editLeg': 'Edit leg',
  'name': 'Name',
  'namePlaceholder': 'Tokyo',
  'color': 'Colour',
  'customColor': 'Custom colour',
  'chooseCustomColor': 'Choose a custom colour',
  'custom': 'Custom',
  'firstDay': 'First day',
  'lastDay': 'Last day',
  'save': 'Save',
  'cancel': 'Cancel',
  'color.Indigo': 'Indigo',
  'color.Emerald': 'Emerald',
  'color.Amber': 'Amber',
  'color.Red': 'Red',
  'color.Sky': 'Sky',
  'color.Violet': 'Violet',
  'color.Teal': 'Teal',
  'color.Pink': 'Pink',
  'issue.name_required': 'Give this leg a name.',
  'issue.name_too_long': 'Keep the name under {max} characters.',
  'issue.color_invalid': 'Pick a valid colour.',
  'issue.range_invalid': 'The last day has to be on or after the first day.',
  'issue.range_out_of_bounds': 'That is past the last day of the trip.',
  'issue.overlap': 'Those days already belong to another leg. Legs can share only a travel day: the last day of one and the first of the next.',
  'issue.limit_reached': 'A trip can have at most {max} legs.',

  // Dialogs and toasts
  'deleteTitle': 'Delete this leg?',
  'deleteMessage': '"{name}" will be removed. The days, bookings and stays inside it are not affected.',
  'legDeleted': 'Leg deleted.',
  'legUpdated': 'Leg updated.',
  'legAdded': 'Leg added.',

  // Request failures
  'errorInvalid': 'That leg is not valid. Check the days and name.',
  'errorSession': 'Your session expired. Reload TREK and try again.',
  'errorTripGone': 'This trip is no longer available.',
  'errorConflict': 'The legs changed somewhere else. Reloading.',
  'errorUnknown': 'Trip Segments did not respond. Try again.',
};

type Entry = keyof typeof en;

/** What code asks for; the plural forms are picked by `t()`. */
export type MessageKey = Exclude<Entry, `${string}.one`>;

/** What a language file may contain. Nothing is required: gaps show the English text. */
export type Messages = Partial<
  Record<MessageKey | `${MessageKey}.${Exclude<Intl.LDMLPluralRule, 'other'>}`, string>
>;
