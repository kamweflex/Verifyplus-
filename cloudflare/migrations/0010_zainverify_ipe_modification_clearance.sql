-- Add Zainverify's documented IPE Modification Clearance to the existing generic service catalogue.
-- It is disabled and unpriced until an administrator sets a VerifyPlus price and explicitly enables it.
INSERT OR IGNORE INTO verification_services
(code, name, category, description, provider_operation, base_cost_kobo, price_kobo, margin_percent, is_enabled, is_refundable, supports_status_check, input_fields_json, authorized_fields_json, sort_order)
VALUES
('ipe_modification_clearance','IPE Modification Clearance','MODIFICATION','Submit an IPE modification clearance Tracking ID and check its processing status. This is distinct from the existing manual NIN Modification service.','ipe.modification',0,0,0,0,0,1,'[{"name":"trackingId","label":"IPE Modification Tracking ID","type":"text","placeholder":"Enter 10–20 character Tracking ID","required":true,"pattern":"^[A-Za-z0-9]{10,20}$","sensitive":true,"helpText":"Enter the Tracking ID issued for the IPE modification request."}]','["requestStatus","trackingNote","newNin","newTrackingId"]',12);
