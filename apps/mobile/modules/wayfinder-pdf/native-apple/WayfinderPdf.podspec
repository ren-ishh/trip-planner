Pod::Spec.new do |s|
  s.name = 'WayfinderPdf'
  s.version = '1.0.0'
  s.summary = 'Offline ticket pages'
  s.author = 'Wayfinder'
  s.homepage = 'https://github.com/ren-ishh/trip-planner'
  s.source = { :git => 'https://github.com/ren-ishh/trip-planner.git' }
  s.license = 'MIT'
  s.platforms = { :ios => '16.4' }
  s.static_framework = true
  s.swift_version = '5.9'
  s.dependency 'ExpoModulesCore'
  s.frameworks = 'PDFKit'
  s.source_files = '*.swift'
end
