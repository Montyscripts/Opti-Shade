cmake_minimum_required(VERSION 3.20)
project(DesktopVisualEnhanceOverlay VERSION 1.0.0 LANGUAGES CXX)

set(CMAKE_CXX_STANDARD 20)
set(CMAKE_CXX_STANDARD_REQUIRED ON)

if(MSVC)
    add_compile_options(/W4 /WX- /MP /permissive- /Zc:preprocessor)
    add_compile_definitions(UNICODE _UNICODE NOMINMAX WIN32_LEAN_AND_MEAN)
endif()

# Source files
set(SOURCES
    src/main.cpp
    src/App.cpp
    src/CaptureManager.cpp
    src/D3D11Renderer.cpp
    src/ShaderPipeline.cpp
    src/OverlayWindow.cpp
    src/HotkeyManager.cpp
    src/ProfileManager.cpp
    src/CubeLutParser.cpp
    src/Profiler.cpp
    src/ControlChannel.cpp
    src/WgcWindowCapture.cpp  # remote-desktop fix: single-window capture (additive)
)

set(HEADERS
    include/App.h
    include/Types.h
    include/CaptureManager.h
    include/D3D11Renderer.h
    include/ShaderPipeline.h
    include/OverlayWindow.h
    include/HotkeyManager.h
    include/ProfileManager.h
    include/CubeLutParser.h
    include/Profiler.h
    include/ControlChannel.h
    include/WgcWindowCapture.h  # remote-desktop fix (additive)
)

add_executable(DesktopVisualEnhanceOverlay WIN32 ${SOURCES} ${HEADERS})

target_include_directories(DesktopVisualEnhanceOverlay PRIVATE
    ${CMAKE_CURRENT_SOURCE_DIR}/include
)

# Link Windows graphics and system libraries
target_link_libraries(DesktopVisualEnhanceOverlay PRIVATE
    d3d11
    dxgi
    d3dcompiler
    dxguid
    dwmapi
    user32
    gdi32
    shell32
    windowsapp  # C++/WinRT activation (Windows.Graphics.Capture) - remote-desktop fix
)

# Custom post-build step to copy HLSL shaders to output directory
add_custom_command(TARGET DesktopVisualEnhanceOverlay POST_BUILD
    COMMAND ${CMAKE_COMMAND} -E make_directory $<TARGET_FILE_DIR:DesktopVisualEnhanceOverlay>/shaders
    COMMAND ${CMAKE_COMMAND} -E copy_directory
        ${CMAKE_CURRENT_SOURCE_DIR}/shaders
        $<TARGET_FILE_DIR:DesktopVisualEnhanceOverlay>/shaders
)
