INSERT INTO services (slug, name, description, unit, position) VALUES
  ('hc', 'HC Support', 'Letters, leave, payroll and employee data', 'HC', 1),
  ('ga', 'GA Support', 'Repairs, cleaning, transport and supplies', 'GA', 2),
  ('room', 'Room Reservation', 'Book a room and check in or out with CICO', NULL, 3),
  ('meals', 'Meals', 'Record your meals with Tapping Meals', NULL, 4),
  ('site', 'Site In/Out', 'Record when you enter or leave the site', NULL, 5);

-- Target days are placeholders until HCGA confirms them.
INSERT INTO categories (unit, name, target_days, direct_to_pic) VALUES
  ('HC', 'Employment letter', 3, 0),
  ('HC', 'Leave and roster', 3, 0),
  ('HC', 'Payroll and benefits', 5, 0),
  ('HC', 'Employee data update', 3, 0),
  ('HC', 'Other HC', 3, 0),
  ('GA', 'Mess and room repair', 2, 0),
  ('GA', 'Office facilities', 2, 0),
  ('GA', 'Cleaning', 1, 1),
  ('GA', 'Vehicle and transport', 2, 0),
  ('GA', 'Supplies', 2, 1),
  ('GA', 'Other GA', 3, 0);
