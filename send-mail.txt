<?php
if ($_SERVER["REQUEST_METHOD"] === "POST") {
    $name    = strip_tags(trim($_POST["Name"] ?? ""));
    $email   = filter_var(trim($_POST["Email"] ?? ""), FILTER_SANITIZE_EMAIL);
    $phone   = strip_tags(trim($_POST["Telephone"] ?? ""));
    $service = strip_tags(trim($_POST["Service"] ?? ""));
    $message = strip_tags(trim($_POST["Message"] ?? ""));

    if (empty($name) || !filter_var($email, FILTER_VALIDATE_EMAIL) || empty($message)) {
        header("Location: contact.html?status=error");
        exit;
    }

    $to      = "info@aslawchambers.co.uk";
    $subject = "New Website Enquiry: " . $service . " - " . $name;
    $body    = "You have received a new enquiry from the AS Law Chambers website:\n\n"
             . "Name: $name\n"
             . "Email: $email\n"
             . "Telephone / WhatsApp: $phone\n"
             . "Area of Support: $service\n\n"
             . "Message:\n$message\n";

    $headers = "From: AS Law Chambers Website <noreply@aslawchambers.co.uk>\r\n"
             . "Reply-To: $name <$email>\r\n"
             . "X-Mailer: PHP/" . phpversion();

    if (mail($to, $subject, $body, $headers)) {
        header("Location: contact.html?status=sent");
    } else {
        header("Location: contact.html?status=error");
    }
    exit;
}
header("Location: contact.html");
exit;
?>
